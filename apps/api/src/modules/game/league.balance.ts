import { LESSON_SABEDORIA } from '../paths/lessons.logic.js';
import { LEAGUES, seasonOf, seeded } from './game.logic.js';

/**
 * The league's balance (#172, #176), with no DB: how many points NPCs (players made by the team, `public.npcs`) earn and
 * when, how a person joins a room, and who moves up or down when a round is settled. Same inputs, same table.
 */

/** Players in a room. */
export const LEAGUE_SIZE = 6;
/** How many move up and down at the end of a round; a room under 4 moves half its players each way. */
export const PROMOTE_TOP = 2;
export const DEMOTE_BOTTOM = 2;

export const PERSONALITIES = [
  'steady',
  'streaky',
  'fader',
  'closer',
  'spiky',
] as const;
export type Personality = (typeof PERSONALITIES)[number];

/** Finished rounds settled at most on one read, a season of 1-day rounds. */
export const CATCH_UP_ROUNDS = 28;
/** Rounds before this one that the room's pace averages. */
export const PACE_ROUNDS = 3;
/** How far the NPCs other than the standout and the relaxed one follow the room's pace (1) over the league's base (0). */
export const RUBBER_BAND = 0.7;
/** The standout ends 1 to STANDOUT_MARGIN above the room's pace: always within two lessons of it. */
export const STANDOUT_MARGIN = 2 * LESSON_SABEDORIA;

/** The pace of a room with no person in it, by league rank. */
export const basePace = (rank: number) => 2 * LESSON_SABEDORIA + 2 * (rank - 1);

/** Each personality's share of its target, from a seeded unit roll, the day of the season (0-27) and a hot streak. */
const FACTOR: Record<
  Personality,
  (u: number, day: number, hot: boolean) => number
> = {
  steady: (u) => 0.8 + 0.2 * u,
  streaky: (u, _day, hot) => (hot ? 1 + 0.3 * u : 0.3 + 0.2 * u),
  fader: (u, day) => 1.3 - (0.8 * day) / 27 + 0.1 * u,
  closer: (u, day) => 0.5 + (0.8 * day) / 27 + 0.1 * u,
  spiky: (u) => (u < 0.2 ? 1.4 + u : 0.4 + 0.3 * u),
};

const unit = (...parts: (string | number)[]) => seeded(...parts) / 2 ** 32;

/** A seat in a round's room; `personality` is null for a person. */
export interface Member {
  id: string;
  league: number;
  room: number;
  personality: Personality | null;
}

/** A person's sabedoria in the round, and their average over the PACE_ROUNDS before it. */
export interface Score {
  sabedoria: number;
  pace: number;
}

export interface Standing {
  id: string;
  sabedoria: number;
  position: number;
  npc: boolean;
}

/** NPCs in a stable seeded order for the round: the first is the standout, the last (with two or more) the relaxed. */
const bySeed = (round: string) => (a: Member, b: Member) =>
  seeded(round, a.id) - seeded(round, b.id) || a.id.localeCompare(b.id);

/** NPC steps land between these shares of the round; what people earn after FREEZE no longer moves the NPCs. */
export const FIRST_STEP = 0.05;
export const FREEZE = 0.9;

/**
 * Each NPC's points for the round (#176). The standout ends 1 to STANDOUT_MARGIN above the room's past pace, so a person
 * who beats their own pace beats it; the relaxed one ends at 0, so rest is never last. The others follow the higher of
 * that pace and the best person's sabedoria today, never above the pace plus one lesson: a person at their pace plus one
 * lesson always finishes in the top 2. `scores` holds the people's sabedoria earned before FREEZE; a room with no person
 * plays the league's base pace.
 */
export function targets(
  round: string,
  rank: number,
  room: Member[],
  scores: Map<string, Score>,
): Map<string, number> {
  const people = room.filter((m) => !m.personality);
  const npcs = room.filter((m) => m.personality).sort(bySeed(round));
  const best = (f: (s: Score) => number) =>
    Math.max(
      ...people.map((p) => f(scores.get(p.id) ?? { sabedoria: 0, pace: 0 })),
    );
  const pace = people.length ? best((s) => s.pace) : basePace(rank);
  const today = people.length ? best((s) => s.sabedoria) : 0;
  const standout =
    Math.floor(pace) + 1 + (seeded(round, rank, 'standout') % STANDOUT_MARGIN);
  const line = Math.min(standout - 1, Math.floor(pace) + LESSON_SABEDORIA);
  const target =
    RUBBER_BAND * Math.max(pace, today) + (1 - RUBBER_BAND) * basePace(rank);
  const day =
    (Date.parse(round) - Date.parse(seasonOf(round).start)) / 86_400_000;
  return new Map(
    npcs.map((m, i) => {
      if (i === 0) return [m.id, standout];
      if (i === npcs.length - 1) return [m.id, 0];
      const hot = seeded(m.id, 'streak', Math.floor(day / 3)) % 2 === 0;
      const points = Math.round(
        target * FACTOR[m.personality!](unit(m.id, round), day, hot),
      );
      return [m.id, Math.max(0, Math.min(line, points))];
    }),
  );
}

/** The lesson-sized steps of an NPC's points due after `elapsed` (0-1) of the round, each at its seeded share `at`. */
export function due(final: number, id: string, round: string, elapsed: number) {
  const steps: { step: number; sabedoria: number; at: number }[] = [];
  for (let step = 0; step * LESSON_SABEDORIA < final; step++) {
    const at =
      FIRST_STEP + (FREEZE - FIRST_STEP) * unit(id, round, 'step', step);
    if (at <= elapsed)
      steps.push({
        step,
        sabedoria: Math.min(LESSON_SABEDORIA, final - step * LESSON_SABEDORIA),
        at,
      });
  }
  return steps;
}

/**
 * The NPC steps due now in every room of the round. The NPCs in no room, played by league, earn theirs only once the
 * round is over (elapsed 1): no table shows them before, and one a person's room takes mid-round starts at 0, under that
 * room's targets, so its cap and its relaxed NPC hold.
 */
export function npcSteps(
  round: string,
  members: Member[],
  free: Member[],
  scores: Map<string, Score>,
  elapsed: number,
) {
  const rooms = new Map<string, Member[]>();
  for (const m of elapsed < 1 ? members : [...members, ...free]) {
    const key = `${m.league}:${m.room}`;
    rooms.set(key, [...(rooms.get(key) ?? []), m]);
  }
  return [...rooms.values()].flatMap((room) =>
    [...targets(round, room[0]!.league, room, scores)].flatMap(([id, final]) =>
      due(final, id, round, elapsed).map((s) => ({ id, ...s })),
    ),
  );
}

/** A room's table from everyone's stored sabedoria, best first; on a tie a person stays ahead of an NPC. */
export function standings(
  room: Member[],
  scores: Map<string, Score>,
): Standing[] {
  return room
    .map((m) => ({
      id: m.id,
      sabedoria: scores.get(m.id)?.sabedoria ?? 0,
      npc: m.personality !== null,
    }))
    .sort(
      (a, b) =>
        b.sabedoria - a.sabedoria ||
        Number(a.npc) - Number(b.npc) ||
        a.id.localeCompare(b.id),
    )
    .map((r, i) => ({ ...r, position: i + 1 }));
}

/**
 * The room a person joins in their league: the first one with fewer than LEAGUE_SIZE people, giving up an NPC that is
 * neither its standout nor its relaxed one when full; otherwise a new room, filled with free NPCs of that league first,
 * then of the nearest leagues, who move there.
 * shortcut: a person joining mid-round can change a room's standout or relaxed NPC after it earned points; fine while
 * rooms are rarely shared.
 */
export function join(
  round: string,
  rank: number,
  members: Member[],
  free: Member[],
): { room: number; add: Member[]; drop: string | null } {
  const rooms = new Map<number, Member[]>();
  for (const m of members.filter((m) => m.league === rank))
    rooms.set(m.room, [...(rooms.get(m.room) ?? []), m]);
  for (const [room, seats] of [...rooms].sort(([a], [b]) => a - b)) {
    if (seats.filter((s) => !s.personality).length >= LEAGUE_SIZE) continue;
    const npcs = seats.filter((s) => s.personality).sort(bySeed(round));
    const drop = seats.length >= LEAGUE_SIZE ? (npcs[1] ?? npcs[0])!.id : null;
    return { room, add: [], drop };
  }
  const room = Math.max(0, ...rooms.keys()) + 1;
  const add = [...free]
    .sort(
      (a, b) =>
        Math.abs(a.league - rank) - Math.abs(b.league - rank) ||
        bySeed(round)(a, b),
    )
    .slice(0, LEAGUE_SIZE - 1)
    .map((m) => ({ ...m, league: rank, room }));
  return { room, add, drop: null };
}

/** Who moves from a settled room: the top up, the bottom down, none below Calouro or above Sábio. A person with no
 * sabedoria in the round does not move: rest is never punished. */
export function moves(table: Standing[], rank: number) {
  const n = table.length;
  const up = Math.min(PROMOTE_TOP, Math.floor(n / 2));
  const down = Math.min(DEMOTE_BOTTOM, Math.floor(n / 2));
  return table.flatMap((r, i) => {
    if (r.sabedoria === 0 && !r.npc) return [];
    if (i < up && r.sabedoria > 0 && rank < LEAGUES.length)
      return [{ id: r.id, npc: r.npc, from: rank, to: rank + 1 }];
    if (i >= n - down && rank > 1)
      return [{ id: r.id, npc: r.npc, from: rank, to: rank - 1 }];
    return [];
  });
}

/**
 * Settles a round from everyone's stored sabedoria (NPCs' steps included): every room as it stood, plus NPC-only rooms for
 * the NPCs no person met (spread evenly, LEAGUE_SIZE at most), so the NPC world moves every round. Returns each seat's
 * final points and position, and who moves.
 */
export function settle(
  round: string,
  members: Member[],
  free: Member[],
  scores: Map<string, Score>,
) {
  const seats = [...members];
  for (let rank = 1; rank <= LEAGUES.length; rank++) {
    const idle = free.filter((m) => m.league === rank).sort(bySeed(round));
    const first =
      Math.max(
        0,
        ...seats.filter((m) => m.league === rank).map((m) => m.room),
      ) + 1;
    const count = Math.ceil(idle.length / LEAGUE_SIZE);
    idle.forEach((m, i) => seats.push({ ...m, room: first + (i % count) }));
  }
  const rooms = new Map<string, Member[]>();
  for (const m of seats) {
    const key = `${m.league}:${m.room}`;
    rooms.set(key, [...(rooms.get(key) ?? []), m]);
  }
  const rows: (Member & Standing)[] = [];
  const moved: ReturnType<typeof moves> = [];
  for (const room of rooms.values()) {
    const { league } = room[0]!;
    const table = standings(room, scores);
    for (const r of table)
      rows.push({ ...room.find((m) => m.id === r.id)!, ...r });
    moved.push(...moves(table, league));
  }
  return { rows, moves: moved };
}
