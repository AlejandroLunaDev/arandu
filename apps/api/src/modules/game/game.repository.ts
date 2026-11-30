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
  leagueOf,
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
import { npcLessons, npcTarget, type Player, table } from './league.balance.js';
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

  /** São Paulo's today. */
  private async calendar(tx: Tx) {
    return one(
      await tx<{ today: string }[]>`
      select to_char(now() at time zone ${TIME_ZONE}, 'YYYY-MM-DD') as today`,
    );
  }

  /** The person's player row, created in Calouro on first use and locked for the rest of the transaction. */
  private async lockPlayer(
    tx: Tx,
    userId: string,
    today: string,
  ): Promise<PlayerRow> {
    await tx`insert into public.players (user_id, league_week) values (${userId}, ${today}) on conflict do nothing`;
    const row = one(
      await tx<PlayerRow[]>`
      select nickname, league, promoted_from, wearing
      from public.players where user_id = ${userId} for update`,
    );
    return row;
  }

  /**
   * Every player's total sabedoria, with what a league table shows of them; `home` is an NPC's home league.
   * shortcut: sums every player's rows on each league read and job run; fine at demo traffic, keep a running total past it.
   */
  private totals(tx: Tx) {
    return tx<
      (Player & {
        home: number | null;
        nickname: string | null;
        avatar_url: string | null;
        guest: boolean;
      })[]
    >`
      select p.user_id as id, coalesce(s.sabedoria, 0)::int as sabedoria, n.user_id is not null as npc,
        n.home::int as home, p.nickname, u.avatar_url, u.google_sub is null and n.user_id is null as guest
      from public.players p
      join public.users u on u.id = p.user_id
      left join public.npcs n using (user_id)
      left join (select user_id, sum(sabedoria) as sabedoria from ${sabedoriaRows(tx)} s group by user_id) s using (user_id)`;
  }

  /** Writes the lessons each NPC plays to close the gap to its target now (#178); a run right after another writes nothing. */
  private async playNpcLessons(tx: Tx) {
    const day = Date.now() / 86_400_000;
    const lessons = (await this.totals(tx)).flatMap((p) =>
      p.home
        ? npcLessons(npcTarget(p.id, p.home, day) - p.sabedoria).map(
            (sabedoria) => ({ id: p.id, sabedoria }),
          )
        : [],
    );
    if (lessons.length)
      await tx`
        insert into public.npc_lessons (user_id, sabedoria)
        select m.id, m.sabedoria from jsonb_to_recordset(${tx.json(lessons)}::jsonb) as m(id uuid, sabedoria int)`;
  }

  league(userId: string): Promise<League> {
    return asPerson(
      this.sql.begin(async (tx) => {
        // shortcut: one lock serialises every league read and job run; fine at demo traffic.
        await tx`select pg_advisory_xact_lock(hashtext('league'))`;
        const { today } = await this.calendar(tx);
        const player = await this.lockPlayer(tx, userId, today);
        await this.playNpcLessons(tx);
        const players = await this.totals(tx);
        const sabedoria = players.find((p) => p.id === userId)!.sabedoria;
        const rank = leagueOf(sabedoria);
        // A person keeps the league of their first unseen move, so they see where they came from.
        const from =
          player.promoted_from ??
          (rank !== player.league ? player.league : null);
        if (rank !== player.league) {
          await tx`
            update public.players set league = ${rank}, promoted_from = ${from}, updated_at = now()
            where user_id = ${userId}`;
          // Every league passed on the way up gives its outfit and caixa (L7), once each; a demotion takes nothing away.
          for (let r = player.league + 1; r <= rank; r++) {
            const { id } = leagueAt(r);
            await tx`insert into public.owned_items (user_id, item) values (${userId}, ${`outfit:${id}`}) on conflict do nothing`;
            await tx`insert into public.caixas (user_id, reason) values (${userId}, ${`promotion:${id}`}) on conflict do nothing`;
          }
        }
        const league = leagueAt(rank);
        const next = LEAGUES[rank];
        let promotion: League['promotion'] = null;
        if (from && from < rank) {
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
          league: {
            id: league.id,
            name: league.name,
            rank,
            min: league.min,
            max: next ? next.min - 1 : null,
          },
          leagues: LEAGUES,
          sabedoria,
          next: next
            ? { id: next.id, name: next.name, missing: next.min - sabedoria }
            : null,
          // Guests (no Google yet) rank only in their own table; signing in keeps the user, so they show up then.
          rows: table(
            players.filter(
              (p) =>
                leagueOf(p.sabedoria) === rank && (!p.guest || p.id === userId),
            ),
            userId,
          ).map((r) => {
            const p = players.find((p) => p.id === r.id)!;
            return {
              position: r.position,
              nickname: p.nickname ?? defaultNickname(r.id),
              avatarUrl: p.avatar_url,
              sabedoria: r.sabedoria,
              you: r.id === userId,
              demo: r.npc,
            };
          }),
          promotion,
          demotion:
            from && from > rank
              ? { from: leagueAt(from).id, to: league.id }
              : null,
        };
      }),
    );
  }

  /** The league job's turn: the NPCs play the lessons due now (#178). */
  async playNpcs(): Promise<void> {
    await this.sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('league'))`;
      await this.playNpcLessons(tx);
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
        // A lesson's caixa holds the sabedoria its lesson gave (#178), already counted from lesson_results.
        const lesson = /^lesson:(\d+):(\d+):(\d+)$/.exec(caixa.reason);
        if (lesson) {
          const [row] = await tx<{ sabedoria: number }[]>`
            select greatest(0, sabedoria)::int as sabedoria from public.lesson_results
            where user_id = ${userId} and discipline_id = ${Number(lesson[1])} and topic = ${Number(lesson[2])}
              and lesson = ${Number(lesson[3])}`;
          contents.sabedoria = row?.sabedoria ?? 0;
        }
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
        const { today } = await this.calendar(tx);
        return this.wardrobeOf(
          tx,
          userId,
          await this.lockPlayer(tx, userId, today),
        );
      }),
    );
  }

  /** Changes the outfit worn (only an owned one; 409 otherwise) or the nickname. */
  updateWardrobe(userId: string, update: WardrobeUpdate): Promise<Wardrobe> {
    return asPerson(
      this.sql.begin(async (tx) => {
        const { today } = await this.calendar(tx);
        let player = await this.lockPlayer(tx, userId, today);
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
