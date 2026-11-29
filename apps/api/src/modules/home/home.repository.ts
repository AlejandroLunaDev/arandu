import { Inject, Injectable } from '@nestjs/common';
import { SQL, type Sql } from '../../core/database/database.module.js';
import { asPerson, TIME_ZONE } from '../progress/progress.repository.js';

/** How far back the greeting looks for what the person did. */
const RECENT_DAYS = 14;
/** The finishes the greeting reads, newest first. */
const RECENT_FINISHES = 20;

/** A lesson or chapter the person finished lately, with what they missed in it. */
export interface RecentFinish {
  day: string;
  subject: string;
  chapter: string;
  /** Null for a chapter finished in one pass. */
  lesson: number | null;
  /** The concepts, statements or prompts of the exercises they missed; a one-pass chapter only counts them. */
  missed: string[];
  mistakes: number;
}

export interface Feedback {
  difficulty: 'facil' | 'justo' | 'dificil' | null;
  variety: 'pouca' | 'boa' | null;
  liking: 'gosta' | 'neutro' | 'nao_gosta' | null;
  quote: string | null;
}

/** What the home talk reads about the person, and the feedback it writes for the team. */
@Injectable()
export class HomeRepository {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  /** The career of the person's journey, and the course they chose there as "course, institution, city"; null with none. */
  async career(
    userId: string,
  ): Promise<{ slug: string; chosen: string | null } | null> {
    const [row] = await this.sql<
      { slug: string | null; chosen: string | null }[]
    >`
      select j.profession_slug as slug,
        case when c.id is not null
          then concat_ws(', ', c.name, coalesce(i.short_name, i.name), coalesce(c.city, 'distance learning')) end as chosen
      from public.journeys j
      left join public.courses c on c.id = j.course_id
      left join public.institutions i on i.id = c.institution_id
      where j.user_id = ${userId}`;
    return row?.slug ? { slug: row.slug, chosen: row.chosen } : null;
  }

  /** Their first name from the account, null for a guest or an account without one. */
  async firstName(userId: string): Promise<string | null> {
    const [row] = await this.sql<{ first: string | null }[]>`
      select nullif(split_part(trim(name), ' ', 1), '') as first from public.users where id = ${userId}`;
    return row?.first ?? null;
  }

  /** The lessons and one-pass chapters finished since the visit before this one (at most RECENT_DAYS back), newest first. */
  recent(userId: string): Promise<RecentFinish[]> {
    // The newest home session is the one this visit opened; the one before it is the last visit.
    const since = this
      .sql`greatest(now() - make_interval(days => ${RECENT_DAYS}), coalesce((
      select started_at from public.arandu_sessions where user_id = ${userId} and kind = 'home'
      order by started_at desc offset 1 limit 1), '-infinity'))`;
    // A missed exercise is named by the piece it was built from: its concept, statement, prompt, situation or sentence.
    return this.sql<RecentFinish[]>`
      select * from (
        select to_char(r.completed_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as day, r.completed_at,
          d.name as subject, coalesce(d.topics[r.topic + 1], d.name) as chapter, r.lesson::int as lesson,
          array(select named from jsonb_array_elements(r.missed) m
            join public.chapter_contents c on c.discipline_id = r.discipline_id and c.topic = (m ->> 'topic')::int
            cross join lateral (select c.content -> 'pieces' -> ((m ->> 'index')::int) as p) x
            cross join lateral (select coalesce(p ->> 'term', p ->> 'right', p ->> 'prompt', p ->> 'situation',
              p ->> 'statement', (select string_agg(w, ' ') from jsonb_array_elements_text(p -> 'words') w)) as named) n
            where named is not null) as missed,
          jsonb_array_length(r.missed) as mistakes
        from public.lesson_results r join public.disciplines d on d.id = r.discipline_id
        where r.user_id = ${userId} and r.completed_at > ${since}
        union all
        select to_char(r.completed_at at time zone ${TIME_ZONE}, 'YYYY-MM-DD'), r.completed_at,
          d.name, coalesce(d.topics[r.topic + 1], d.name), null, '{}', r.mistakes
        from public.chapter_results r join public.disciplines d on d.id = r.discipline_id
        where r.user_id = ${userId} and r.completed_at > ${since}
          and not exists (select 1 from public.lesson_results l
            where l.user_id = r.user_id and l.discipline_id = r.discipline_id and l.topic = r.topic)
      ) f order by completed_at desc limit ${RECENT_FINISHES}`;
  }

  /** Whether a home talk of the last 7 days already told how the career feels to them. */
  async toldLiking(userId: string): Promise<boolean> {
    const [row] = await this.sql`
      select 1 from public.arandu_feedback
      where user_id = ${userId} and liking is not null and updated_at > now() - interval '7 days' limit 1`;
    return row !== undefined;
  }

  /** Fills what this turn learned about the experience; what an earlier turn learned is never erased. */
  async saveFeedback(
    sessionId: string,
    userId: string,
    { difficulty, variety, liking, quote }: Feedback,
  ): Promise<void> {
    if (!difficulty && !variety && !liking && !quote) return;
    await asPerson(this.sql`
      insert into public.arandu_feedback (session_id, user_id, difficulty, variety, liking, quote)
      values (${sessionId}, ${userId}, ${difficulty}, ${variety}, ${liking}, ${quote?.slice(0, 300) ?? null})
      on conflict (session_id) do update set
        difficulty = coalesce(excluded.difficulty, arandu_feedback.difficulty),
        variety = coalesce(excluded.variety, arandu_feedback.variety),
        liking = coalesce(excluded.liking, arandu_feedback.liking),
        quote = coalesce(excluded.quote, arandu_feedback.quote),
        updated_at = now()`);
  }
}
