import type {
  Caixa,
  CaixaContents,
  League,
  Season,
  Shop,
  ShopItemId,
  ShopPurchase,
  Wardrobe,
  WardrobeUpdate,
} from '@arandu/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { TransactionSql } from 'postgres';
import { SQL, type Sql } from '../../core/database/database.module.js';
import { addDays } from '../progress/progress.logic.js';
import {
  asPerson,
  madeChapters,
  ProgressRepository,
  sabedoriaRows,
  TIME_ZONE,
  toWallet,
  walletColumns,
  type WalletRow,
} from '../progress/progress.repository.js';
import {
  FREE_TRACK,
  LEAGUES,
  leagueAt,
  LEVELS,
  levelOf,
  MAX_MARCADORES,
  PER_LEVEL,
  PLUS_TRACK,
  defaultNickname,
  promotionOf,
  rewardAt,
  rollCaixa,
  rollShopCaixa,
  seasonOf,
  SHOP_ITEMS,
  shopTier,
} from './game.logic.js';
import {
  DEMOTE_BOTTOM,
  join,
  type Member,
  PACE_ROUNDS,
  PROMOTE_TOP,
  type Score,
  CATCH_UP_ROUNDS,
  FREEZE,
  npcSteps,
  settle,
  standings,
} from './league.balance.js';
import {
  caixaNotFound,
  caixaOpen,
  levelClaimed,
  levelNotReached,
  marcadoresFull,
  outfitNotOwned,
  promotionBought,
} from './game.errors.js';
import {
  notEnoughCurrency,
  notEnoughPeixinhos,
} from '../progress/progress.errors.js';
import { one } from '../../core/database/one.js';

type Tx = Sql | TransactionSql;

interface PlayerRow {
  nickname: string | null;
  league: number;
  promoted_from: number | null;
  wearing: string | null;
}

interface CaixaRow {
  id: number;
  reason: string;
  created_at: Date;
  opened_at: Date | null;
  contents: CaixaContents | null;
}

const toCaixa = (r: CaixaRow): Caixa => ({
  id: r.id,
  reason: r.reason,
  createdAt: r.created_at.toISOString(),
  openedAt: r.opened_at?.toISOString() ?? null,
  // Caixas opened before #153 have no vidas.
  contents: r.contents && { ...r.contents, vidas: r.contents.vidas ?? 0 },
});

/** The game around studying (L1-L7, K1): league, season, caixas, shop and wardrobe. */
@Injectable()
export class GameRepository {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    private readonly progress: ProgressRepository,
  ) {}

  /** São Paulo's today and the league round of game_settings: its first day, length in days, end and share gone by. */
  private async calendar(tx: Tx) {
    const row = one(
      await tx<
        {
          today: string;
          start: string;
          days: number;
          ends_at: Date;
          elapsed: number;
        }[]
      >`
      select to_char(r.local, 'YYYY-MM-DD') as today, to_char(r.start, 'YYYY-MM-DD') as start, r.days,
        (r.start + r.days * interval '1 day') at time zone ${TIME_ZONE} as ends_at,
        (extract(epoch from r.local - r.start) / (r.days * 86400))::float8 as elapsed
      from (
        select now() at time zone ${TIME_ZONE} as local, s.league_period_days::int as days,
          (s.league_anchor_on + s.league_period_days * floor(
            ((now() at time zone ${TIME_ZONE})::date - s.league_anchor_on)::numeric / s.league_period_days)::int
          )::timestamp as start
        from public.game_settings s
      ) r`,
    );
    return row;
  }

  /** The person's player row, created in Calouro on first use and locked for the rest of the transaction. */
  private async lockPlayer(
    tx: Tx,
    userId: string,
    start: string,
  ): Promise<PlayerRow> {
    await tx`insert into public.players (user_id, league_week) values (${userId}, ${start}) on conflict do nothing`;
    const row = one(
      await tx<PlayerRow[]>`
      select nickname, league, promoted_from, wearing
      from public.players where user_id = ${userId} for update`,
    );
    return row;
  }

  /** A round's seats, with each player's nickname and avatar; `personality` marks an NPC. */
  private seats(tx: Tx, round: string) {
    return tx<
      (Member & { nickname: string | null; avatar_url: string | null })[]
    >`
      select m.user_id as id, m.league::int as league, m.room::int as room, n.personality, p.nickname, u.avatar_url
      from public.league_members m
      join public.players p using (user_id)
      join public.users u on u.id = m.user_id
      left join public.npcs n using (user_id)
      where m.round = ${round}`;
  }

  /** The NPCs in no room of a round, in their league now. */
  private free(tx: Tx, round: string) {
    return tx<Member[]>`
      select n.user_id as id, p.league::int as league, 0 as room, n.personality
      from public.npcs n join public.players p using (user_id)
      where not exists (select 1 from public.league_members m where m.round = ${round} and m.user_id = n.user_id)`;
  }

  /**
   * Players' sabedoria in a round (only what was earned before the `until` share of it, when given), and their average
   * over the PACE_ROUNDS rounds before it. An NPC's comes from its steps.
   */
  private async scores(
    tx: Tx,
    ids: string[],
    round: string,
    days: number,
    until: number | null = null,
  ): Promise<Map<string, Score>> {
    if (!ids.length) return new Map();
    const rows = await tx<{ id: string; sabedoria: number; before: number }[]>`
      select r.user_id as id,
        coalesce(sum(r.sabedoria) filter (where r.day >= ${round}::date and (${until}::float8 is null
          or r.completed_at < (${round}::date + ${until}::float8 * ${days}::int * interval '1 day') at time zone ${TIME_ZONE})), 0)::int as sabedoria,
        coalesce(sum(r.sabedoria) filter (where r.day < ${round}::date), 0)::int as before
      from (
        select s.user_id, s.sabedoria, s.completed_at, (s.completed_at at time zone ${TIME_ZONE})::date as day
        from ${sabedoriaRows(tx)} s
      ) r
      where r.user_id = any(${ids}::uuid[])
        and r.day >= ${round}::date - ${PACE_ROUNDS * days}::int and r.day < ${round}::date + ${days}::int
      group by r.user_id`;
    return new Map(
      rows.map((r) => [
        r.id,
        { sabedoria: r.sabedoria, pace: r.before / PACE_ROUNDS },
      ]),
    );
  }

  /**
   * Settles every finished round not settled yet, oldest first and once each (league_rounds marks it).
   * shortcut: after a long time with no league read only the last CATCH_UP_ROUNDS are played; older ones are skipped.
   */
  private async settleRounds(tx: Tx, current: string, days: number) {
    const { last } = one(
      await tx<{ last: string | null }[]>`
      select to_char(max(round), 'YYYY-MM-DD') as last from public.league_rounds`,
    );
    const rounds: string[] = [];
    for (
      let round = last ? addDays(last, days) : addDays(current, -days);
      round < current;
      round = addDays(round, days)
    )
      rounds.push(round);
    for (const round of rounds.slice(-CATCH_UP_ROUNDS))
      await this.settleRound(tx, round, days);
  }

  /**
   * Writes the NPC steps of a round due after `elapsed` of it, from what its people earned before FREEZE. A step written
   * before only grows: shown points never go down, and a repeated or late run writes nothing twice.
   */
  private async writeNpcSteps(
    tx: Tx,
    round: string,
    days: number,
    elapsed: number,
  ) {
    const members = await this.seats(tx, round);
    const people = members.filter((m) => !m.personality).map((m) => m.id);
    const steps = npcSteps(
      round,
      members,
      await this.free(tx, round),
      await this.scores(tx, people, round, days, Math.min(elapsed, FREEZE)),
      elapsed,
    );
    if (!steps.length) return;
    await tx`
      insert into public.npc_lessons (user_id, round, step, sabedoria, completed_at)
      select m.id, ${round}::date, m.step, m.sabedoria,
        (${round}::date + m.at * ${days}::int * interval '1 day') at time zone ${TIME_ZONE}
      from jsonb_to_recordset(${tx.json(steps)}::jsonb) as m(id uuid, step int, sabedoria int, at float8)
      on conflict (user_id, round, step) do update set sabedoria = excluded.sabedoria
        where excluded.sabedoria > npc_lessons.sabedoria`;
  }

  /** Freezes a round's points and positions, moves players up and down, and gives a promoted person its outfit and caixa (L7). */
  private async settleRound(tx: Tx, round: string, days: number) {
    await this.writeNpcSteps(tx, round, days, 1);
    const members = await this.seats(tx, round);
    const free = await this.free(tx, round);
    const { rows, moves } = settle(
      round,
      members,
      free,
      await this.scores(
        tx,
        [...members, ...free].map((m) => m.id),
        round,
        days,
      ),
    );
    if (rows.length)
      await tx`
        insert into public.league_members ${tx(
          rows.map((r) => ({
            round,
            user_id: r.id,
            league: r.league,
            room: r.room,
            sabedoria: r.sabedoria,
            position: r.position,
          })),
        )}
        on conflict (round, user_id) do update set sabedoria = excluded.sabedoria, position = excluded.position`;
    if (moves.length)
      // A person keeps the league of their first unseen move, so they see where they came from.
      await tx`
        update public.players p set league = m.league,
          promoted_from = case when m.npc then p.promoted_from else coalesce(p.promoted_from, p.league) end,
          updated_at = now()
        from jsonb_to_recordset(${tx.json(moves.map((m) => ({ id: m.id, npc: m.npc, league: m.to })))}::jsonb)
          as m(id uuid, npc boolean, league int)
        where p.user_id = m.id`;
    // A demotion takes nothing away: outfits and caixas stay owned.
    for (const m of moves.filter((m) => !m.npc && m.to > m.from)) {
      const to = leagueAt(m.to).id;
      await tx`insert into public.owned_items (user_id, item) values (${m.id}, ${`outfit:${to}`}) on conflict do nothing`;
      await tx`insert into public.caixas (user_id, reason) values (${m.id}, ${`promotion:${to}`}) on conflict do nothing`;
    }
    await tx`insert into public.league_rounds (round) values (${round})`;
  }

  /** The person's league and room this round, joined in their league on their first read of it. */
  private async seat(
    tx: Tx,
    userId: string,
    rank: number,
    round: string,
  ): Promise<{ league: number; room: number }> {
    const members = await this.seats(tx, round);
    const mine = members.find((m) => m.id === userId);
    if (mine) return mine;
    const free = await this.free(tx, round);
    const { room, add, drop } = join(round, rank, members, free);
    if (drop)
      await tx`delete from public.league_members where round = ${round} and user_id = ${drop}`;
    await tx`insert into public.league_members ${tx(
      [{ id: userId }, ...add].map((m) => ({
        round,
        user_id: m.id,
        league: rank,
        room,
      })),
    )}`;
    const moved = add
      .filter((m) => free.find((f) => f.id === m.id)?.league !== rank)
      .map((m) => m.id);
    if (moved.length)
      await tx`update public.players set league = ${rank}, updated_at = now() where user_id = any(${moved}::uuid[])`;
    return { league: rank, room };
  }

  /** A room's table now, best first, from everyone's stored sabedoria. */
  private async table(
    tx: Tx,
    userId: string,
    cal: { start: string; days: number },
    rank: number,
    room: number,
  ): Promise<League['rows']> {
    const seats = (await this.seats(tx, cal.start)).filter(
      (m) => m.league === rank && m.room === room,
    );
    const scores = await this.scores(
      tx,
      seats.map((m) => m.id),
      cal.start,
      cal.days,
    );
    return standings(seats, scores).map((r) => {
      const seat = seats.find((m) => m.id === r.id)!;
      return {
        position: r.position,
        nickname: seat.nickname ?? defaultNickname(r.id),
        avatarUrl: seat.avatar_url,
        sabedoria: r.sabedoria,
        you: r.id === userId,
        demo: r.npc,
      };
    });
  }

  league(userId: string): Promise<League> {
    return asPerson(
      this.sql.begin(async (tx) => {
        // shortcut: one lock serialises every league read, so settling and seating never race; fine at demo traffic.
        await tx`select pg_advisory_xact_lock(hashtext('league'))`;
        const cal = await this.calendar(tx);
        await this.settleRounds(tx, cal.start, cal.days);
        const player = await this.lockPlayer(tx, userId, cal.start);
        const seat = await this.seat(tx, userId, player.league, cal.start);
        // A room just opened shows its NPCs' due steps now, not at the job's next run.
        await this.writeNpcSteps(tx, cal.start, cal.days, cal.elapsed);
        const league = leagueAt(player.league);
        const from = player.promoted_from;
        let promotion: League['promotion'] = null;
        if (from && from < player.league) {
          const caixa = one(
            await tx<{ id: number }[]>`
            select id::int from public.caixas where user_id = ${userId} and reason = ${`promotion:${league.id}`}`,
          );
          promotion = {
            from: leagueAt(from).id,
            to: league.id,
            caixaId: caixa.id,
          };
        }
        return {
          league: { ...league, rank: player.league },
          round: {
            startsOn: cal.start,
            days: cal.days,
            endsAt: cal.ends_at.toISOString(),
          },
          promoteTop: PROMOTE_TOP,
          demoteBottom: DEMOTE_BOTTOM,
          rows: await this.table(tx, userId, cal, seat.league, seat.room),
          promotion,
          demotion:
            from && from > player.league
              ? { from: leagueAt(from).id, to: league.id }
              : null,
        };
      }),
    );
  }

  /** The league job's turn: settles the finished rounds and writes the NPC steps due now (#176). */
  async playNpcs(): Promise<void> {
    await this.sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('league'))`;
      const cal = await this.calendar(tx);
      await this.settleRounds(tx, cal.start, cal.days);
      await this.writeNpcSteps(tx, cal.start, cal.days, cal.elapsed);
    });
  }

  /** Clears the unseen promotion or demotion. */
  async promotionSeen(userId: string): Promise<void> {
    await this
      .sql`update public.players set promoted_from = null, updated_at = now() where user_id = ${userId}`;
  }

  /** Adds a reward to the wallet: peixinhos, the currency, extra lives, a page marker (max 2). A caixa's sabedoria stays in it. */
  private async reward(
    tx: Tx,
    userId: string,
    r: {
      peixinhos?: number;
      currency?: number;
      vidas?: number;
      marcador?: boolean;
    },
  ): Promise<void> {
    await this.progress.lockWallet(tx, userId);
    await tx`
      update public.wallets set
        peixinhos = peixinhos + ${r.peixinhos ?? 0},
        currency = currency + ${r.currency ?? 0},
        vidas = vidas + ${r.vidas ?? 0},
        -- At the max a won page marker is not kept: the person already has every one they can hold.
        marcadores = least(${MAX_MARCADORES}, marcadores + ${r.marcador ? 1 : 0}),
        updated_at = now()
      where user_id = ${userId}`;
  }

  private async seasonState(tx: Tx, userId: string) {
    const { today } = await this.calendar(tx);
    const season = seasonOf(today);
    const { sabedoria } = one(
      await tx<{ sabedoria: number }[]>`
      select coalesce(sum(sabedoria), 0)::int as sabedoria from ${sabedoriaRows(tx)} s
      where user_id = ${userId}
        and (completed_at at time zone ${TIME_ZONE})::date between ${season.start}::date and ${season.endsOn}::date`,
    );
    return { ...season, sabedoria, level: levelOf(sabedoria) };
  }

  async season(userId: string): Promise<Season> {
    const state = await this.seasonState(this.sql, userId);
    const claims = await this.sql<{ level: number }[]>`
      select level from public.season_claims where user_id = ${userId} and season = ${state.season}`;
    const claimed = new Set(claims.map((c) => c.level));
    return {
      season: state.season,
      endsOn: state.endsOn,
      sabedoria: state.sabedoria,
      level: state.level,
      perLevel: PER_LEVEL,
      free: FREE_TRACK.map((reward, i) => ({
        level: i + 1,
        reward,
        ready: i + 1 <= state.level,
        claimed: claimed.has(i + 1),
      })),
      plus: PLUS_TRACK.map((p) => ({ ...p, locked: true as const })),
    };
  }

  /** Takes a reached level's free reward, once. 409 before the level or when already taken. */
  async claim(userId: string, level: number): Promise<Season> {
    await asPerson(
      this.sql.begin(async (tx) => {
        const state = await this.seasonState(tx, userId);
        if (level > Math.min(state.level, LEVELS)) throw levelNotReached();
        const inserted = await tx`
          insert into public.season_claims (user_id, season, level) values (${userId}, ${state.season}, ${level})
          on conflict do nothing returning 1`;
        if (!inserted.length) throw levelClaimed();
        const reward = rewardAt(level);
        if (reward.kind === 'caixa')
          await tx`insert into public.caixas (user_id, reason) values (${userId}, ${`season:${state.season}:${level}`})
            on conflict do nothing`;
        else
          await this.reward(tx, userId, {
            peixinhos: reward.kind === 'peixinhos' ? reward.amount : 0,
            marcador: reward.kind === 'marcador',
          });
      }),
    );
    return this.season(userId);
  }

  /** The person's caixas, newest first. Finishing every made chapter of a subject earns the "demo_finished" one here. */
  caixas(userId: string): Promise<Caixa[]> {
    return asPerson(
      (async () => {
        await this.sql`
          insert into public.caixas (user_id, reason)
          select ${userId}, 'demo_finished' where exists (
            select 1 from public.chapter_results r join public.disciplines d on d.id = r.discipline_id
            where r.user_id = ${userId} and r.topic < ${madeChapters(this.sql)}
            group by d.id having count(distinct r.topic) >= ${madeChapters(this.sql)})
          on conflict do nothing`;
        const rows = await this.sql<CaixaRow[]>`
          select id::int, reason, created_at, opened_at, contents from public.caixas
          where user_id = ${userId} order by created_at desc, id desc`;
        return rows.map(toCaixa);
      })(),
    );
  }

  /**
   * Opens a caixa: its contents are rolled here (a bought one within its tier's ranges) and added at once. 404 when not
   * theirs, 409 when already open.
   */
  open(userId: string, id: number): Promise<Caixa> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const [caixa] = await tx<{ opened: boolean; reason: string }[]>`
          select opened_at is not null as opened, reason from public.caixas
          where id = ${id} and user_id = ${userId} for update`;
        if (!caixa) throw caixaNotFound();
        if (caixa.opened) throw caixaOpen();
        const tier = shopTier(caixa.reason);
        const contents = tier ? rollShopCaixa(tier) : rollCaixa();
        await this.reward(tx, userId, contents);
        if (contents.roomItem)
          await tx`insert into public.owned_items (user_id, item) values (${userId}, ${`room:${contents.roomItem}`})
            on conflict do nothing`;
        const row = one(
          await tx<CaixaRow[]>`
          update public.caixas set opened_at = now(), contents = ${tx.json(contents)}
          where id = ${id} returning id::int, reason, created_at, opened_at, contents`,
        );
        return toCaixa(row);
      }),
    );
  }

  /** The Monday of this São Paulo week. */
  private async monday(tx: Tx): Promise<string> {
    const row = one(
      await tx<{ monday: string }[]>`
      select to_char(date_trunc('week', now() at time zone ${TIME_ZONE}), 'YYYY-MM-DD') as monday`,
    );
    return row.monday;
  }

  /** The shop (#153): its items, and this week's promotion with whether the person bought it. */
  async shop(userId: string): Promise<Shop> {
    const monday = await this.monday(this.sql);
    const { item, endsAt } = promotionOf(monday);
    const bought = await this.sql`
      select 1 from public.shop_promotions where user_id = ${userId} and week = ${monday}`;
    return {
      items: SHOP_ITEMS,
      promotion: { ...item, endsAt, bought: bought.length > 0 },
    };
  }

  /**
   * Buys a shop item: its price is taken and what it gives added, or, for a caixa, a caixa to open. 409 with too few
   * peixinhos or currency (nothing is taken), a second promotion of the week, or a page marker with every one held.
   */
  buy(userId: string, id: ShopItemId): Promise<ShopPurchase> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const row = await this.progress.lockWallet(tx, userId);
        const monday = id === 'promotion' ? await this.monday(tx) : null;
        const item = monday
          ? promotionOf(monday).item
          : SHOP_ITEMS.find((i) => i.id === id);
        if (!item) throw new Error(`No shop item ${id}`);
        if (item.gives.marcador === 100 && row.marcadores >= MAX_MARCADORES)
          throw marcadoresFull();
        if (row[item.pays] < item.price)
          throw item.pays === 'peixinhos'
            ? notEnoughPeixinhos()
            : notEnoughCurrency();
        if (monday) {
          const inserted = await tx`
            insert into public.shop_promotions (user_id, week) values (${userId}, ${monday})
            on conflict do nothing returning 1`;
          if (!inserted.length) throw promotionBought();
        }
        // A caixa's gives are rolled when it is opened; any other item gives its fixed amounts (min = max) now.
        const fixed = item.caixa ? null : item.gives;
        const caixa = item.caixa
          ? one(
              await tx<{ id: number }[]>`
              insert into public.caixas (user_id, reason)
              values (${userId}, ${`shop:${item.id}:`}::text || gen_random_uuid()::text) returning id::int`,
            )
          : null;
        const change = {
          peixinhos: fixed?.peixinhos.min ?? 0,
          currency: 0,
          vidas: fixed?.vidas.min ?? 0,
          marcadores: fixed?.marcador === 100 ? 1 : 0,
        };
        change[item.pays] -= item.price;
        const updated = one(
          await tx<WalletRow[]>`
          update public.wallets set peixinhos = peixinhos + ${change.peixinhos},
            currency = currency + ${change.currency}, vidas = vidas + ${change.vidas},
            marcadores = marcadores + ${change.marcadores}, updated_at = now()
          where user_id = ${userId} returning ${walletColumns(tx)}`,
        );
        return {
          wallet: toWallet(updated, new Date()),
          caixaId: caixa?.id ?? null,
        };
      }),
    );
  }

  private async wardrobeOf(
    tx: Tx,
    userId: string,
    player: PlayerRow,
  ): Promise<Wardrobe> {
    const items = await tx<{ item: string }[]>`
      select item from public.owned_items where user_id = ${userId}`;
    const owned = new Set(items.map((i) => i.item));
    const outfits = LEAGUES.map((l, i) => ({
      id: l.id,
      owned: i === 0 || owned.has(`outfit:${l.id}`),
    }));
    const highest = outfits.filter((o) => o.owned).at(-1)!.id;
    const wearing =
      outfits.find((o) => o.id === player.wearing && o.owned)?.id ?? highest;
    return {
      outfits,
      roomItems: [...owned]
        .filter((i) => i.startsWith('room:'))
        .map((i) => i.slice(5)),
      wearing,
      nickname: player.nickname,
    };
  }

  wardrobe(userId: string): Promise<Wardrobe> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const { start } = await this.calendar(tx);
        return this.wardrobeOf(
          tx,
          userId,
          await this.lockPlayer(tx, userId, start),
        );
      }),
    );
  }

  /** Changes the outfit worn (only an owned one; 409 otherwise) or the nickname. */
  updateWardrobe(userId: string, update: WardrobeUpdate): Promise<Wardrobe> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const { start } = await this.calendar(tx);
        let player = await this.lockPlayer(tx, userId, start);
        if (update.wearing) {
          const { outfits } = await this.wardrobeOf(tx, userId, player);
          if (!outfits.find((o) => o.id === update.wearing)?.owned)
            throw outfitNotOwned();
        }
        const values: Partial<Pick<PlayerRow, 'wearing' | 'nickname'>> = {};
        if (update.wearing !== undefined) values.wearing = update.wearing;
        if (update.nickname !== undefined) values.nickname = update.nickname;
        if (Object.keys(values).length) {
          player = one(
            await tx<PlayerRow[]>`
            update public.players set ${tx(values)}, updated_at = now() where user_id = ${userId}
            returning nickname, league, promoted_from, wearing`,
          );
        }
        return this.wardrobeOf(tx, userId, player);
      }),
    );
  }
}
