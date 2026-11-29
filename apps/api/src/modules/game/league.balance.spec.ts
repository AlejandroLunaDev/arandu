import { LESSON_SABEDORIA } from '../paths/lessons.logic.js';
import { addDays } from '../progress/progress.logic.js';
import {
  due,
  FIRST_STEP,
  FREEZE,
  join,
  LEAGUE_SIZE,
  type Member,
  moves,
  npcSteps,
  PACE_ROUNDS,
  PERSONALITIES,
  type Score,
  settle,
  STANDOUT_MARGIN,
  standings,
  type Standing,
  targets,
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
    const free = world().filter((n) => !seated.has(n.id));
    // The person studies before FREEZE; the NPCs' steps are written by the end of the round, as the job does.
    const scores = new Map<string, Score>([['you', { sabedoria, pace }]]);
    for (const step of npcSteps(round, members, free, scores, 1))
      scores.set(step.id, {
        sabedoria: (scores.get(step.id)?.sabedoria ?? 0) + step.sabedoria,
        pace: 0,
      });
    const result = settle(round, members, free, scores);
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

describe('NPC targets and steps', () => {
  const round = '2026-12-01';
  const room: Member[] = [
    { id: 'you', league: 2, room: 1, personality: null },
    ...NPCS.slice(6, 11).map((n) => ({ ...n, room: 1 })),
  ];
  const at = (sabedoria: number, pace = 6) =>
    targets(round, 2, room, new Map([['you', { sabedoria, pace }]]));
  /** A room's table once every NPC reached its target. */
  const tableOf = (
    seats: Member[],
    rank: number,
    you: Score,
    r = round,
  ): Standing[] => {
    const scores = new Map<string, Score>([['you', you]]);
    for (const [id, final] of targets(r, rank, seats, scores))
      scores.set(id, { sabedoria: final, pace: 0 });
    return standings(seats, scores);
  };

  it('raises the NPCs when the room studies today, never past the pace plus one lesson', () => {
    const quiet = at(0);
    const busy = at(40);
    const sum = (t: Map<string, number>) =>
      [...t.values()].reduce((a, b) => a + b, 0);
    expect(sum(busy)).toBeGreaterThan(sum(quiet));
    for (const [id, points] of quiet)
      expect(busy.get(id)!).toBeGreaterThanOrEqual(points);
    const standout = Math.max(...busy.values());
    for (const points of busy.values())
      if (points !== standout)
        expect(points).toBeLessThanOrEqual(6 + LESSON_SABEDORIA);
  });

  it('keeps a person at their pace plus one lesson in the top 2, in every league and round', () => {
    for (let day = 0; day < 60; day++)
      for (let rank = 1; rank <= 6; rank++)
        for (const pace of [0, 3.5, 8, 20]) {
          const seats: Member[] = [
            { id: 'you', league: rank, room: 1, personality: null },
            ...NPCS.slice(0, 5).map((n) => ({ ...n, league: rank, room: 1 })),
          ];
          const you = {
            sabedoria: Math.ceil(pace) + LESSON_SABEDORIA,
            pace,
          };
          const table = tableOf(seats, rank, you, addDays(round, day));
          expect(table.find((r) => r.id === 'you')!.position).toBeLessThan(3);
        }
  });

  it('has one relaxed NPC at 0, behind a resting person', () => {
    expect([...at(0).values()].filter((p) => p === 0)).toHaveLength(1);
    expect(tableOf(room, 2, { sabedoria: 0, pace: 6 }).at(-1)).toMatchObject({
      npc: true,
      sabedoria: 0,
    });
  });

  it('lands steps between FIRST_STEP and FREEZE, growing with the round', () => {
    const total = (elapsed: number) =>
      due(13, 'npc-7', round, elapsed).reduce((a, s) => a + s.sabedoria, 0);
    expect(total(FIRST_STEP - 0.01)).toBe(0);
    let shown = 0;
    for (let elapsed = 0; elapsed <= 1; elapsed += 0.05) {
      expect(total(elapsed)).toBeGreaterThanOrEqual(shown);
      shown = total(elapsed);
    }
    expect(total(FREEZE)).toBe(13);
    const steps = due(13, 'npc-7', round, 1);
    expect(steps.map((s) => s.sabedoria)).toEqual([4, 4, 4, 1]);
    expect(steps.every((s) => s.at <= FREEZE)).toBe(true);
  });

  it('plays the NPCs in no room by league, only once the round is over', () => {
    expect(npcSteps(round, [], NPCS, new Map(), 0.5)).toEqual([]);
    const steps = npcSteps(round, [], NPCS, new Map(), 1);
    expect(new Set(steps.map((s) => s.id)).size).toBeGreaterThan(20);
  });

  it('keeps the top 2 within reach and a relaxed NPC at 0 for a person who opens the league late', () => {
    for (let day = 0; day < 60; day++)
      for (let rank = 1; rank <= 6; rank++)
        for (const pace of [0, 3.5, 8])
          for (const late of [0.3, 0.9]) {
            const r = addDays(round, day);
            // Steps as the DB keeps them: one per NPC and index, only ever raised.
            const written = new Map<
              string,
              { id: string; sabedoria: number }
            >();
            const write = (steps: ReturnType<typeof npcSteps>) => {
              for (const s of steps) {
                const key = `${s.id}#${s.step}`;
                const before = written.get(key)?.sabedoria ?? 0;
                written.set(key, {
                  id: s.id,
                  sabedoria: Math.max(before, s.sabedoria),
                });
              }
            };
            write(npcSteps(r, [], NPCS, new Map(), late));
            const { room, add } = join(r, rank, [], NPCS);
            const seats: Member[] = [
              { id: 'you', league: rank, room, personality: null },
              ...add,
            ];
            const you = { sabedoria: Math.ceil(pace) + LESSON_SABEDORIA, pace };
            const free = NPCS.filter((n) => !add.some((a) => a.id === n.id));
            write(npcSteps(r, seats, free, new Map([['you', you]]), 1));
            const totals = new Map<string, Score>([['you', you]]);
            for (const { id, sabedoria } of written.values())
              totals.set(id, {
                sabedoria: (totals.get(id)?.sabedoria ?? 0) + sabedoria,
                pace: 0,
              });
            const table = standings(seats, totals);
            expect(table.find((t) => t.id === 'you')!.position).toBeLessThan(3);
            expect(table.some((t) => t.npc && t.sabedoria === 0)).toBe(true);
          }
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
    const points = targets(
      round,
      1,
      members,
      new Map([['p1', { sabedoria: 4, pace: 8 }]]),
    );
    expect(points.get(drop!)).toBeGreaterThan(0);
    expect(points.get(drop!)).toBeLessThan(Math.max(...points.values()));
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
