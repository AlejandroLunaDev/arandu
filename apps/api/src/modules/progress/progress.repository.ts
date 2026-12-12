import type {
  AchievementCode,
  BookClosing,
  BookReflectionRequest,
  DailyGift,
  Experience,
  Summary,
  Wallet,
} from '@arandu/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { TransactionSql } from 'postgres';
import { PersonGoneError } from '../memory/memory.repository.js';
import { SQL, type Sql } from '../../core/database/database.module.js';
import {
  CONTINUE_PRICE,
  CURIOSITY_QUESTIONS,
  DAILY_PEIXINHOS,
  type Finish,
  LESSON_PRICE,
  nextMidnight,
  TIME_ZONE,
} from './progress.logic.js';
import {
  notEnoughCurrency,
  notEnoughPeixinhos,
  notEnoughVidas,
} from './progress.errors.js';
import { one } from '../../core/database/one.js';

export { TIME_ZONE };

type Tx = Sql | TransactionSql;

/**
 * Everything that counts as studying, aliased by the caller: chapters finished in one pass and lessons (#123). The
 * patinhas and the days studied read this.
 */
export const studyRows = (sql: Tx) => sql`(
  select user_id, sabedoria, completed_at from public.chapter_results
  union all
  select user_id, sabedoria, completed_at from public.lesson_results)`;

/**
 * Everything that gave sabedoria, aliased by the caller: studying, and the caixas opened (#145), on the day they were
 * opened, and the league NPCs' steps (#176). League, season and totals read this, never chapter_results alone.
 */
export const sabedoriaRows = (sql: Tx) => sql`(
  select user_id, sabedoria, completed_at from public.chapter_results
  union all
  select user_id, sabedoria, completed_at from public.lesson_results
  union all
  select user_id, sabedoria, completed_at from public.lesson_replays
  union all
  select user_id, (contents ->> 'sabedoria')::int, opened_at from public.caixas
  -- A lesson's caixa shows the sabedoria its lesson_results row already counts (#178).
  where opened_at is not null and contents ? 'sabedoria' and reason not like 'lesson:%'
  union all
  select user_id, sabedoria, completed_at from public.npc_lessons)`;

/** The wallet columns every query returns, for toWallet; `giftDue` while the São Paulo day's gift is not given. */
export const walletColumns = (sql: Tx) => sql`peixinhos, currency, marcadores,
  vidas, peixinhos_on is distinct from (now() at time zone ${TIME_ZONE})::date as "giftDue"`;

/** The day's gift: what is missing to reach DAILY_PEIXINHOS, while it is due; more than that is kept. */
const giftOf = (row: WalletRow) =>
  row.giftDue ? Math.max(0, DAILY_PEIXINHOS - row.peixinhos) : 0;

/**
 * Locks the wallet, created on first use with a day's peixinhos (not the column's older default), and gives the day's
 * gift if it is still due. Returns the wallet after it and the peixinhos the gift gave (0 when already given).
 */
export async function openWallet(
  tx: Tx,
  userId: string,
): Promise<{ row: WalletRow; gift: number }> {
  await tx`
    insert into public.wallets (user_id, peixinhos) values (${userId}, ${DAILY_PEIXINHOS}) on conflict do nothing`;
  const row = one(
    await tx<WalletRow[]>`
    select ${walletColumns(tx)} from public.wallets where user_id = ${userId} for update`,
  );
  if (!row.giftDue) return { row, gift: 0 };
  const gift = giftOf(row);
  const given = one(
    await tx<WalletRow[]>`
    update public.wallets set peixinhos = peixinhos + ${gift},
      peixinhos_on = (now() at time zone ${TIME_ZONE})::date, updated_at = now()
    where user_id = ${userId} returning ${walletColumns(tx)}`,
  );
  return { row: given, gift };
}

/** The chapters a subject offers at most: the demo plays its first 2 (#161). */
// shortcut: older chapters past the 2nd stay stored but unplayed; raise this when full subjects are made.
export const DEMO_CHAPTERS = 2;

/**
 * SQL for how many leading topics of the discipline aliased `d` have a stored chapter for the same topic text, up to
 * DEMO_CHAPTERS: the chapters a book offers (the paths list the same run), so no screen points at a chapter that would be
 * generated live, and a book is finished with the chapters it shows.
 */
export const madeChapters = (sql: Tx) => sql`
  least(coalesce((
    select min(g.t)::int from generate_series(0, cardinality(coalesce(d.topics, '{}')) - 1) g(t)
    where not exists (
      select 1 from public.chapter_contents s
      where s.discipline_id = d.id and s.topic = g.t and s.topic_text = d.topics[g.t + 1])
  ), cardinality(coalesce(d.topics, '{}'))), ${DEMO_CHAPTERS})`;

/**
 * Inside a finish's transaction: records the experience once every made chapter of the subject is finished, with the
 * journey's career when the subject is the journey's or in that career's grid (the person moves the journey from
 * subject to subject of one career). True only for the finish that ends it.
 */
export async function endExperience(
  tx: Tx,
  userId: string,
  disciplineId: number,
): Promise<boolean> {
  const rows = await tx`
    insert into public.experiences (user_id, discipline_id, profession_slug, course_id)
    select ${userId}, d.id, j.profession_slug, j.course_id
    from public.disciplines d
    left join public.journeys j on j.user_id = ${userId} and (j.discipline_id = d.id or exists (
      select 1 from public.career_grids g join public.professions p on p.id = g.profession_id
      join public.curriculum_subjects cs on cs.source_id = g.source_id
      join public.grid_disciplines gd on gd.curriculum_subject_id = cs.id
      where p.slug = j.profession_slug and gd.discipline_id = d.id))
    where d.id = ${disciplineId} and ${madeChapters(tx)} > 0
      and (select count(*) from public.chapter_results r
        where r.user_id = ${userId} and r.discipline_id = d.id and r.topic < ${madeChapters(tx)}) >= ${madeChapters(tx)}
    on conflict do nothing returning 1`;
  return rows.length > 0;
}

/** A subject the person studied, as Arandu's chats see it. */
export interface Studied {
  name: string;
  /** Chapters finished, of the made ones people can open. */
  done: number;
  made: number;
  /** The program's topics of the made chapters, in chapter order (the institution's syllabus): what Arandu may teach. */
  topics: string[];
  /** The chapter with the most mistakes; null when none had any. */
  stuck: string | null;
  feeling: BookReflectionRequest | null;
  suggestion: BookClosing['suggestion'] | null;
}

export interface WalletRow {
  peixinhos: number;
  currency: number;
  marcadores: number;
  vidas: number;
  giftDue: boolean;
}

export function toWallet(row: WalletRow, now: Date): Wallet {
  return {
    peixinhos: row.peixinhos,
    dailyPeixinhos: DAILY_PEIXINHOS,
    dailyGift: giftOf(row),
    nextRefillAt: nextMidnight(now).toISOString(),
    lessonPrice: LESSON_PRICE,
    currency: row.currency,
    continuePrice: CONTINUE_PRICE,
    marcadores: row.marcadores,
    vidas: row.vidas,
  };
}

export async function asPerson<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const { code, constraint_name } = error as {
      code?: string;
      constraint_name?: string;
    };
    if (code === '23503' && constraint_name?.endsWith('_user_id_fkey'))
      throw new PersonGoneError();
    throw error;
  }
}

/** Each person's wallet and the chapters they finished: the economy and progress of the daily loop. */
@Injectable()
export class ProgressRepository {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  /**
   * The person's wallet row, created on first use and locked for the rest of the transaction. Spending gives the day's
   * gift first, so a gift not yet opened never blocks a lesson.
   */
  async lockWallet(tx: Tx, userId: string): Promise<WalletRow> {
    return (await openWallet(tx, userId)).row;
  }

  /** The wallet as it is, its day's gift still waiting (`dailyGift`) until POST /me/daily-gift gives it. */
  async wallet(userId: string): Promise<Wallet> {
    const [row] = await this.sql<WalletRow[]>`
      select ${walletColumns(this.sql)} from public.wallets where user_id = ${userId}`;
    // No wallet yet: its first use creates it with a day's peixinhos, so nothing is missing that day.
    return toWallet(
      row ?? {
        peixinhos: DAILY_PEIXINHOS,
        currency: 0,
        marcadores: 0,
        vidas: 0,
        giftDue: false,
      },
      new Date(),
    );
  }

  /** The day's gift, once per São Paulo day: what is missing to reach DAILY_PEIXINHOS. 0 once given. */
  dailyGift(userId: string): Promise<DailyGift> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const { row, gift } = await openWallet(tx, userId);
        return { peixinhos: gift, wallet: toWallet(row, new Date()) };
      }),
    );
  }

  /**
   * Takes peixinhos (entering a lesson), currency (going on after a lesson's last life) or an extra life (1 life back).
   * 409 `not_enough_peixinhos`, `not_enough_currency` or `not_enough_vidas` with too few, and nothing is taken.
   */
  pay(
    userId: string,
    what: 'peixinhos' | 'currency' | 'vidas',
    amount: number,
  ): Promise<Wallet> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const row = await this.lockWallet(tx, userId);
        if (row[what] < amount)
          throw {
            peixinhos: notEnoughPeixinhos,
            currency: notEnoughCurrency,
            vidas: notEnoughVidas,
          }[what]();
        const updated = one(
          await tx<WalletRow[]>`
          update public.wallets set ${tx(what)} = ${tx(what)} - ${amount}, updated_at = now()
          where user_id = ${userId} returning ${walletColumns(tx)}`,
        );
        return toWallet(updated, new Date());
      }),
    );
  }

  /** Every chapter the person finished, oldest first. */
  // shortcut: reads all of a person's finishes (a demo has tens); keep a running summary if people reach thousands.
  finishes(userId: string): Promise<Finish[]> {
    return this.sql<Finish[]>`
      select discipline_id::int as "disciplineId", topic, mistakes, relampago_mistakes as "relampagoMistakes",
        completed_at as "completedAt",
        to_char(completed_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as day
      from public.chapter_results where user_id = ${userId} order by completed_at`;
  }

  /** When the person asked their first questions about the cards, oldest first: enough for "Curiosidade de gato". */
  async questionTimes(userId: string): Promise<Date[]> {
    const rows = await this.sql<{ created_at: Date }[]>`
      select created_at from public.chapter_questions where user_id = ${userId}
      order by created_at limit ${CURIOSITY_QUESTIONS}`;
    return rows.map((r) => r.created_at);
  }

  async topicCounts(disciplineIds: number[]): Promise<Map<number, number>> {
    if (!disciplineIds.length) return new Map();
    const rows = await this.sql<{ id: number; n: number }[]>`
      select d.id::int, ${madeChapters(this.sql)} as n from public.disciplines d where d.id in ${this.sql(disciplineIds)}`;
    return new Map(rows.map((r) => [r.id, r.n]));
  }

  /** Stores the achievements earned, each once: one already stored keeps its first date (#196). */
  async saveAchievements(
    userId: string,
    earned: { code: AchievementCode; earnedAt: string }[],
  ): Promise<void> {
    if (!earned.length) return;
    await this.sql`
      insert into public.user_achievements (user_id, achievement_code, earned_at)
      select ${userId}, e.code, e."earnedAt"
      from jsonb_to_recordset(${this.sql.json(earned)}::jsonb) as e(code text, "earnedAt" timestamptz)
      on conflict do nothing`;
  }

  /** The achievements catalog in its order, with when the person earned each; null while locked. */
  achievementRows(userId: string): Promise<
    {
      code: AchievementCode;
      name: string;
      description: string;
      earnedAt: Date | null;
    }[]
  > {
    return this.sql`
      select a.code, a.name, a.description, u.earned_at as "earnedAt"
      from public.achievements a
      left join public.user_achievements u on u.achievement_code = a.code and u.user_id = ${userId}
      order by a.position`;
  }

  async sabedoria(userId: string): Promise<{ total: number; week: number }> {
    const row = one(
      await this.sql<{ total: number; week: number }[]>`
      select coalesce(sum(sabedoria), 0)::int as total,
        -- Lives lost this week can outweigh what it earned: the week shows 0 then.
        greatest(0, coalesce(sum(sabedoria) filter (
          where completed_at at time zone ${TIME_ZONE} >= date_trunc('week', now() at time zone ${TIME_ZONE})
        ), 0))::int as week
      from ${sabedoriaRows(this.sql)} s where user_id = ${userId}`,
    );
    return row;
  }

  /** When the person studied (a chapter or a lesson finished), oldest first: the patinhas. */
  studyTimes(userId: string): Promise<{ completedAt: Date; day: string }[]> {
    return this.sql<{ completedAt: Date; day: string }[]>`
      select completed_at as "completedAt",
        to_char(completed_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as day
      from ${studyRows(this.sql)} s where user_id = ${userId} order by completed_at`;
  }

  /** The lessons done per chapter of a subject, for the path. */
  async lessonsDone(
    userId: string,
    disciplineId: number,
  ): Promise<Map<number, Set<number>>> {
    const rows = await this.sql<{ topic: number; lessons: number[] }[]>`
      select topic, array_agg(lesson::int) as lessons from public.lesson_results
      where user_id = ${userId} and discipline_id = ${disciplineId} group by topic`;
    return new Map(rows.map((r) => [r.topic, new Set(r.lessons)]));
  }

  /** Today's São Paulo day and the Monday of its week. */
  async calendar(): Promise<{ today: string; monday: string }> {
    const row = one(
      await this.sql<{ today: string; monday: string }[]>`
      select to_char(now() at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as today,
        to_char(date_trunc('week', now() at time zone ${TIME_ZONE}), 'YYYY-MM-DD') as monday`,
    );
    return row;
  }

  /** The person's weekly goal and the subject their path is on. */
  async journey(userId: string): Promise<{
    weeklyGoal: 3 | 5 | 7 | null;
    discipline: { id: number; name: string; topics: string[] } | null;
  }> {
    const [row] = await this.sql<
      {
        weekly_goal: 3 | 5 | 7 | null;
        id: number | null;
        name: string | null;
        topics: string[] | null;
      }[]
    >`
      select j.weekly_goal, d.id::int, d.name, coalesce(d.topics[1:${madeChapters(this.sql)}], '{}') as topics
      from public.journeys j left join public.disciplines d on d.id = j.discipline_id
      where j.user_id = ${userId}`;
    return {
      weeklyGoal: row?.weekly_goal ?? null,
      discipline:
        row?.id != null
          ? { id: row.id, name: row.name!, topics: row.topics! }
          : null,
    };
  }

  /** S4: each finished chapter of a book with its mistakes and how many exercises it has, the questions and the feeling. */
  async reflection(userId: string, disciplineId: number) {
    const chapters = await this.sql<
      { topic: number; mistakes: number; items: number }[]
    >`
      select r.topic, r.mistakes, coalesce(jsonb_array_length(c.content -> 'exercises'), 0)::int as items
      from public.chapter_results r
      left join public.chapter_contents c on c.discipline_id = r.discipline_id and c.topic = r.topic
      where r.user_id = ${userId} and r.discipline_id = ${disciplineId} order by r.topic`;
    const { questions } = one(
      await this.sql<{ questions: number }[]>`
      select count(*)::int as questions from public.chapter_questions
      where user_id = ${userId} and discipline_id = ${disciplineId}`,
    );
    const [row] = await this.sql<
      (BookReflectionRequest & { closing: BookClosing | null })[]
    >`
      select chips, text, closing from public.book_reflections where user_id = ${userId} and discipline_id = ${disciplineId}`;
    return {
      chapters,
      questions,
      feeling: row ? { chips: row.chips, text: row.text } : null,
      closing: row?.closing ?? null,
    };
  }

  /** The subjects the person finished, newest first, with their career and closing suggestion. */
  async experiences(userId: string): Promise<Experience[]> {
    const rows = await this.sql<
      {
        id: number;
        name: string;
        slug: string | null;
        profession: string | null;
        completed_at: Date;
        suggestion: BookClosing['suggestion'] | null;
      }[]
    >`
      select d.id::int, d.name, p.slug, p.name as profession, e.completed_at, b.closing ->> 'suggestion' as suggestion
      from public.experiences e
      join public.disciplines d on d.id = e.discipline_id
      left join public.professions p on p.slug = e.profession_slug
      left join public.book_reflections b on b.user_id = e.user_id and b.discipline_id = e.discipline_id
      where e.user_id = ${userId} order by e.completed_at desc`;
    return rows.map((r) => ({
      discipline: { id: r.id, name: r.name },
      profession:
        r.slug && r.profession ? { slug: r.slug, name: r.profession } : null,
      completedAt: r.completed_at.toISOString(),
      suggestion: r.suggestion,
    }));
  }

  /**
   * The careers the person tried (the journey's and their finished subjects'), each with its first-semester subjects that
   * have content (`total`) and how many of them the person finished (`done`): the career is finished when they match.
   */
  async careers(userId: string): Promise<Summary['careers']> {
    return this.sql<Summary['careers']>`
      with tried as (
        select profession_slug as slug from public.journeys where user_id = ${userId} and profession_slug is not null
        union
        select profession_slug from public.experiences where user_id = ${userId} and profession_slug is not null
      ), subjects as (
        select distinct p.slug, p.name, d.id as discipline_id
        from tried t
        join public.professions p on p.slug = t.slug
        join public.career_grids g on g.profession_id = p.id
        join public.curriculum_subjects cs on cs.source_id = g.source_id and (cs.term = 1 or (cs.term is null and cs.year = 1))
        join public.grid_disciplines gd on gd.curriculum_subject_id = cs.id
        join public.disciplines d on d.id = gd.discipline_id
        where ${madeChapters(this.sql)} > 0
      )
      select s.slug, s.name, count(e.discipline_id)::int as done, count(*)::int as total
      from subjects s
      left join public.experiences e on e.user_id = ${userId} and e.discipline_id = s.discipline_id
      group by s.slug, s.name order by s.name`;
  }

  /** The institutions with a real curriculum of the career of the person's experience in this subject, up to 5. */
  async institutionsOf(
    userId: string,
    disciplineId: number,
  ): Promise<{ career: string; institutions: string[] } | null> {
    const [row] = await this.sql<{ career: string; institutions: string[] }[]>`
      select p.name as career, array(
        select distinct coalesce(i.short_name, i.name) from public.courses c
        join public.institutions i on i.id = c.institution_id
        where c.profession_id = p.id and exists (select 1 from public.curriculum_subjects cs where cs.course_id = c.id)
        order by 1 limit 5) as institutions
      from public.experiences e join public.professions p on p.slug = e.profession_slug
      where e.user_id = ${userId} and e.discipline_id = ${disciplineId}`;
    return row ?? null;
  }

  /** Keeps Arandu's first closing of a book: one written at the same time by a second read is dropped. */
  async saveClosing(
    userId: string,
    disciplineId: number,
    closing: BookClosing,
  ): Promise<void> {
    await this.sql`
      update public.book_reflections set closing = ${this.sql.json(closing as never)}
      where user_id = ${userId} and discipline_id = ${disciplineId} and closing is null`;
  }

  /** The subjects the person studied: how far they got, where it was hardest and how it felt, for Arandu's chats. */
  async studied(userId: string): Promise<Studied[]> {
    return this.sql<Studied[]>`
      select d.name, ${madeChapters(this.sql)} as made,
        coalesce(d.topics[1:${madeChapters(this.sql)}], '{}') as topics,
        (select count(*)::int from public.chapter_results r
          where r.user_id = ${userId} and r.discipline_id = d.id) as done,
        (select d.topics[r.topic + 1] from public.chapter_results r
          where r.user_id = ${userId} and r.discipline_id = d.id and r.mistakes > 0
          order by r.mistakes desc, r.topic limit 1) as stuck,
        case when b.user_id is null then null
          else jsonb_build_object('chips', b.chips, 'text', b.text) end as feeling,
        b.closing ->> 'suggestion' as suggestion
      from public.disciplines d
      left join public.book_reflections b on b.user_id = ${userId} and b.discipline_id = d.id
      where d.id in (
        select discipline_id from public.chapter_results where user_id = ${userId}
        union select discipline_id from public.lesson_results where user_id = ${userId})
      order by d.name`;
  }

  async saveReflection(
    userId: string,
    disciplineId: number,
    { chips, text }: BookReflectionRequest,
  ): Promise<void> {
    await asPerson(this.sql`
      insert into public.book_reflections (user_id, discipline_id, chips, text)
      values (${userId}, ${disciplineId}, ${chips}, ${text})
      on conflict (user_id, discipline_id) do update
        set chips = excluded.chips, text = excluded.text, updated_at = now()`);
  }

  async discipline(
    id: number,
  ): Promise<{ id: number; name: string; topics: string[] } | null> {
    const [row] = await this.sql<
      { id: number; name: string; topics: string[] }[]
    >`
      select d.id::int, d.name, coalesce(d.topics[1:${madeChapters(this.sql)}], '{}') as topics
      from public.disciplines d where d.id = ${id}`;
    return row ?? null;
  }
}
