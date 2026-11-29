import { LESSON_SABEDORIA } from '../paths/lessons.logic.js';
import { addDays } from '../progress/progress.logic.js';
import {
  join,
  LEAGUE_SIZE,
  type Member,
  moves,
  PACE_ROUNDS,
  PERSONALITIES,
  settle,
  STANDOUT_MARGIN,
  standings,
  type Standing,
} from './league.balance.js';

/** The 35 NPCs as the migration seeds them: 6 per league, 5 in Sábio. */
const NPCS: Member[] = Array.from({ length: 35 }, (_, i) => ({
  id: `npc-${i + 1}`,
  league: Math.floor(i / 6) + 1,
  room: 0,
  personality: PERSONALITIES[i % PERSONALITIES.length]!,
}));
const SEASON = '2026-11-30';

/** Lessons a person does on a day of the season; null when they do not open the league that day. */
const PROFILES: Record<string, (day: number) => number | null> = {
  daily: () => 2,
  streaky: (day) => (day % 5 < 3 ? 3 : 0),
  'quits after a week': (day) => (day < 7 ? 2 : null),
  'rests one day': (day) => (day === 10 ? 0 : 2),
};

/** 28 one-day rounds of one person against the NPC world, with the same functions the repository runs. */
function simulate(lessons: (day: number) => number | null) {
  const leagues = new Map(NPCS.map((n) => [n.id, n.league]));
  const history: number[] = [];
  const days: {
    played: number | null;
    pace: number;
    table: Standing[];
  }[] = [];
  const moved: ReturnType<typeof moves> = [];
  let rank = 1;
  for (let day = 0; day < 28; day++) {
    const round = addDays(SEASON, day);
    const world = () => NPCS.map((n) => ({ ...n, league: leagues.get(n.id)! }));
    const played = lessons(day);
    let members: Member[] = [];
    if (played !== null) {
      const { room, add } = join(round, rank, [], world());
      members = [{ id: 'you', league: rank, room, personality: null }, ...add];
      for (const m of add) leagues.set(m.id, rank);
    }
    const seated = new Set(members.map((m) => m.id));
    const sabedoria = (played ?? 0) * LESSON_SABEDORIA;
    const pace =
      history.slice(-PACE_ROUNDS).reduce((a, b) => a + b, 0) / PACE_ROUNDS;
    const result = settle(
      round,
      members,
      world().filter((n) => !seated.has(n.id)),
      new Map([['you', { sabedoria, pace }]]),
    );
    const me = result.rows.find((r) => r.id === 'you');
    days.push({
      played,
      pace,
      table: me
        ? result.rows
            .filter((r) => r.league === me.league && r.room === me.room)
            .sort((a, b) => a.position - b.position)
        : [],
    });
    for (const m of result.moves)
      if (m.id === 'you') rank = m.to;
      else leagues.set(m.id, m.to);
    moved.push(...result.moves);
    history.push(sabedoria);
  }
  return { days, moved, leagues };
}

describe.each(Object.entries(PROFILES))(
  '28 days of a %s person',
  (_name, profile) => {
    const run = simulate(profile);
    const played = run.days.filter((d) => d.played !== null);

    it('always has a standout rival within two lessons above their pace', () => {
      for (const { table, pace } of played) {
        const best = Math.max(
          ...table.filter((r) => r.npc).map((r) => r.sabedoria),
        );
        expect(best).toBeGreaterThan(pace);
        expect(best - pace).toBeLessThanOrEqual(STANDOUT_MARGIN);
        expect(STANDOUT_MARGIN).toBe(2 * LESSON_SABEDORIA);
      }
    });

    it('is never last on a day they rest', () => {
      for (const { table, played: lessons } of played)
        if (lessons === 0) {
          const me = table.find((r) => r.id === 'you')!;
          expect(me.position).toBeLessThan(table.length);
        }
    });

    it('sees NPCs move up and down between leagues', () => {
      const npcs = run.moved.filter((m) => m.npc);
      expect(npcs.some((m) => m.to > m.from)).toBe(true);
      expect(npcs.some((m) => m.to < m.from)).toBe(true);
      expect(new Set(npcs.map((m) => m.id)).size).toBeGreaterThan(20);
      expect([...run.leagues.values()].every((l) => l >= 1 && l <= 6)).toBe(
        true,
      );
    });

    it('gives the same table for the same inputs', () => {
      expect(simulate(profile)).toEqual(run);
    });
  },
);

describe('standings', () => {
  const round = '2026-12-01';
  const room: Member[] = [
    { id: 'you', league: 2, room: 1, personality: null },
    ...NPCS.slice(6, 11).map((n) => ({ ...n, room: 1 })),
  ];
  const scores = new Map([['you', { sabedoria: 8, pace: 6 }]]);

  it('starts NPCs at 0 and grows them to the settled table', () => {
    const at = (elapsed: number) =>
      new Map(
        standings(round, 2, room, scores, elapsed).map((r) => [
          r.id,
          r.sabedoria,
        ]),
      );
    const start = at(0);
    const half = at(0.5);
    const end = at(1);
    for (const n of room.slice(1)) {
      expect(start.get(n.id)).toBe(0);
      expect(half.get(n.id)!).toBeLessThanOrEqual(end.get(n.id)!);
    }
    const settled = settle(round, room, [], scores).rows;
    for (const r of settled) expect(r.sabedoria).toBe(end.get(r.id));
  });

  it('has one relaxed NPC that rests and keeps a resting person ahead of it', () => {
    const table = standings(
      round,
      2,
      room,
      new Map([['you', { sabedoria: 0, pace: 6 }]]),
      1,
    );
    expect(table.filter((r) => r.npc && r.sabedoria === 0)).toHaveLength(1);
    expect(table.at(-1)).toMatchObject({ npc: true, sabedoria: 0 });
  });
});

describe('moves', () => {
  const row = (id: string, sabedoria: number, npc = true): Standing => ({
    id,
    sabedoria,
    npc,
    position: 0,
  });
  const room = [
    row('a', 9),
    row('b', 8),
    row('c', 7),
    row('d', 6),
    row('e', 5),
    row('f', 4),
  ];

  it('moves the top 2 up and the bottom 2 down', () => {
    expect(moves(room, 3)).toEqual([
      { id: 'a', npc: true, from: 3, to: 4 },
      { id: 'b', npc: true, from: 3, to: 4 },
      { id: 'e', npc: true, from: 3, to: 2 },
      { id: 'f', npc: true, from: 3, to: 2 },
    ]);
  });

  it('never moves down from Calouro or up from Sábio', () => {
    expect(moves(room, 1).every((m) => m.to === 2)).toBe(true);
    expect(moves(room, 6).every((m) => m.to === 5)).toBe(true);
  });

  it('never moves a person with no sabedoria in the round', () => {
    const resting = [...room.slice(0, 5), row('you', 0, false)];
    expect(moves(resting, 3).map((m) => m.id)).toEqual(['a', 'b', 'e']);
  });

  it('never promotes with no sabedoria', () => {
    expect(moves([row('a', 0), row('b', 0)], 3)).toEqual([
      { id: 'b', npc: true, from: 3, to: 2 },
    ]);
  });

  it('moves half each way in a room under 4', () => {
    expect(moves(room.slice(0, 3), 3).map((m) => m.to)).toEqual([4, 2]);
    expect(moves(room.slice(0, 1), 3)).toEqual([]);
  });
});

describe('join', () => {
  const round = '2026-12-01';

  it('opens a room filled with NPCs of the league, then of the nearest leagues', () => {
    const free = [
      ...NPCS.slice(0, 3),
      ...NPCS.slice(6, 9),
      ...NPCS.slice(18, 21),
    ];
    const { room, add, drop } = join(round, 1, [], free);
    expect(room).toBe(1);
    expect(drop).toBeNull();
    expect(add).toHaveLength(LEAGUE_SIZE - 1);
    expect(add.every((m) => m.league === 1 && m.room === 1)).toBe(true);
    const from = add.map((m) => NPCS.find((n) => n.id === m.id)!.league);
    expect(from.sort((a, b) => a - b)).toEqual([1, 1, 1, 2, 2]);
  });

  it('joins the room of the league with people and gives up an NPC that is neither standout nor relaxed', () => {
    const members: Member[] = [
      { id: 'p1', league: 1, room: 1, personality: null },
      ...NPCS.slice(0, 5).map((n) => ({ ...n, room: 1 })),
    ];
    const { room, add, drop } = join(round, 1, members, []);
    expect({ room, add }).toEqual({ room: 1, add: [] });
    const table = standings(
      round,
      1,
      members,
      new Map([['p1', { sabedoria: 4, pace: 8 }]]),
      1,
    ).filter((r) => r.npc);
    const dropped = table.find((r) => r.id === drop)!;
    expect(dropped).toBeDefined();
    expect(dropped.sabedoria).toBeGreaterThan(0);
    expect(dropped.sabedoria).toBeLessThan(table[0]!.sabedoria);
  });

  it('opens a new room once a room holds LEAGUE_SIZE people', () => {
    const members: Member[] = Array.from({ length: 6 }, (_, i) => ({
      id: `p${i}`,
      league: 1,
      room: 1,
      personality: null,
    }));
    expect(join(round, 1, members, NPCS.slice(0, 6)).room).toBe(2);
  });
});
