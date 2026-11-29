import { describe, expect, it } from 'vitest';
import { LEAGUES, leagueOf } from './game.logic.js';
import {
  npcLessons,
  npcTarget,
  SABIO_WIDTH,
  table,
  TABLE_ROWS,
  WANDER,
} from './league.balance.js';

/** The 35 NPCs as the migration spreads them: 6 per home league, 5 in Sábio. */
const NPCS = Array.from({ length: 35 }, (_, i) => ({
  id: `npc-${i + 1}`,
  home: Math.floor(i / 6) + 1,
}));
const START = Date.parse('2026-11-30T03:00:00Z') / 86_400_000;
const RUN = 5 / (24 * 60);

describe('npcLessons', () => {
  it('closes the gap with lessons of 10-25 and replays losing 5 or 10, never past it', () => {
    for (let gap = -300; gap <= 300; gap++) {
      const lessons = npcLessons(gap);
      for (const l of lessons) expect([10, 15, 20, 25, -5, -10]).toContain(l);
      const left = gap - lessons.reduce((a, b) => a + b, 0);
      expect(left).toBeGreaterThan(-5);
      expect(left).toBeLessThan(10);
      expect(Math.sign(left) * Math.sign(gap)).toBeGreaterThanOrEqual(0);
    }
  });

  it('plays nothing when the NPC is at its target', () => {
    expect(npcLessons(0)).toEqual([]);
    expect(npcLessons(9)).toEqual([]);
    expect(npcLessons(-4)).toEqual([]);
  });
});

describe('npcTarget', () => {
  it('stays around the home range, WANDER past each end, never below 0', () => {
    for (const { id, home } of NPCS) {
      const lo = LEAGUES[home - 1]!.min;
      const hi = LEAGUES[home]?.min ?? lo + SABIO_WIDTH;
      for (let day = START; day < START + 60; day += 0.25) {
        const t = npcTarget(id, home, day);
        expect(t).toBeGreaterThanOrEqual(
          Math.max(0, lo - WANDER * (hi - lo) - 1),
        );
        expect(t).toBeLessThanOrEqual(hi + WANDER * (hi - lo) + 1);
      }
    }
  });

  it('is the same for the same NPC and moment', () => {
    expect(npcTarget('npc-3', 2, START + 1.5)).toBe(
      npcTarget('npc-3', 2, START + 1.5),
    );
  });
});

describe('a month of the league job', () => {
  /** Runs the job every 5 minutes for 30 days from no rows, as the repository does: each NPC plays toward its target. */
  function month() {
    const totals = new Map(NPCS.map((n) => [n.id, 0]));
    const leagues = new Map(NPCS.map((n) => [n.id, new Set<number>()]));
    let busiest = 0;
    for (let day = START; day < START + 30; day += RUN) {
      for (const { id, home } of NPCS) {
        const lessons = npcLessons(npcTarget(id, home, day) - totals.get(id)!);
        if (day > START) busiest = Math.max(busiest, lessons.length);
        const total = totals.get(id)! + lessons.reduce((a, b) => a + b, 0);
        expect(total).toBeGreaterThanOrEqual(0);
        totals.set(id, total);
        leagues.get(id)!.add(leagueOf(total));
      }
    }
    return { leagues, busiest };
  }

  it('moves NPCs into the next league up and down, never two away from home, a lesson or two per run', () => {
    const { leagues, busiest } = month();
    const up = NPCS.filter((n) => leagues.get(n.id)!.has(n.home + 1));
    const down = NPCS.filter((n) => leagues.get(n.id)!.has(n.home - 1));
    expect(up.length).toBeGreaterThan(5);
    expect(down.length).toBeGreaterThan(5);
    for (const n of NPCS)
      for (const l of leagues.get(n.id)!)
        expect(Math.abs(l - n.home)).toBeLessThanOrEqual(1);
    expect(busiest).toBeLessThanOrEqual(2);
    // 8640 runs of 35 NPCs.
  }, 30_000);
});

describe('table', () => {
  const players = Array.from({ length: 30 }, (_, i) => ({
    id: `p${String(i).padStart(2, '0')}`,
    sabedoria: 300 - i * 5,
    npc: i % 2 === 1,
  }));

  it('lists the best TABLE_ROWS, best first, and the person at their real position below them', () => {
    const rows = table(players, 'p27');
    expect(rows).toHaveLength(TABLE_ROWS + 1);
    expect(rows.slice(0, TABLE_ROWS).map((r) => r.position)).toEqual(
      Array.from({ length: TABLE_ROWS }, (_, i) => i + 1),
    );
    expect(rows.at(-1)).toMatchObject({ id: 'p27', position: 28 });
  });

  it('does not repeat a person already in the best rows', () => {
    expect(table(players, 'p03')).toHaveLength(TABLE_ROWS);
  });

  it('keeps a person ahead of an NPC on a tie', () => {
    const rows = table(
      [
        { id: 'a', sabedoria: 50, npc: true },
        { id: 'b', sabedoria: 50, npc: false },
      ],
      'b',
    );
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
  });
});
