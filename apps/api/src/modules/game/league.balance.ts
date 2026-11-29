import { LESSON_SABEDORIA, LIFE_COST } from '../paths/lessons.logic.js';
import { LEAGUES, seeded } from './game.logic.js';

/**
 * The league's balance (#178), with no DB. A league is a range of total sabedoria, so nobody competes for a seat: NPCs
 * (players made by the team, `public.npcs`) only fill the tables, earning and losing sabedoria like people do while
 * they wander around their home league, sometimes into the next one up or down.
 */

/** Rows a league table shows: the best ones, plus the person at their real position when below them. */
export const TABLE_ROWS = 20;
/** How far past its home range an NPC wanders, as a share of that range's width. */
export const WANDER = 0.4;
/** The width Sábio, with no upper bound, is played as. */
export const SABIO_WIDTH = 400;

const unit = (...parts: (string | number)[]) => seeded(...parts) / 2 ** 32;

/**
 * The total sabedoria an NPC heads for at `day` (days since the epoch, fractional): two seeded waves of 9-15 and 3-5
 * days across its home range, stretched WANDER past each end, never below 0.
 */
export function npcTarget(id: string, home: number, day: number): number {
  const lo = LEAGUES[home - 1]!.min;
  const hi = LEAGUES[home]?.min ?? lo + SABIO_WIDTH;
  const wave = (n: number, min: number, span: number) =>
    Math.sin(
      (2 * Math.PI * day) / (min + span * unit(id, 'period', n)) +
        2 * Math.PI * unit(id, 'phase', n),
    );
  const w = 0.5 + (0.5 + WANDER) * (0.6 * wave(1, 9, 6) + 0.4 * wave(2, 3, 2));
  return Math.max(0, Math.round(lo + (hi - lo) * w));
}

/**
 * The lessons an NPC plays to close the gap to its target: first finishes of 10-25 (a lesson with lives lost) while it is
 * 10 or more behind, replays losing 5 or 10 while it is 5 or more ahead. Never past the target, so a total stays >= 0.
 */
export function npcLessons(gap: number): number[] {
  const out: number[] = [];
  for (let left = gap; left >= 2 * LIFE_COST || left <= -LIFE_COST;) {
    const step =
      left > 0
        ? Math.min(LESSON_SABEDORIA, left - (left % LIFE_COST))
        : Math.max(-2 * LIFE_COST, left - (left % LIFE_COST));
    out.push(step);
    left -= step;
  }
  return out;
}

export interface Player {
  id: string;
  sabedoria: number;
  npc: boolean;
}

/** A league's table, best first (on a tie a person stays ahead of an NPC): the best TABLE_ROWS, plus `you` below them. */
export function table(players: Player[], you: string) {
  const ranked = [...players]
    .sort(
      (a, b) =>
        b.sabedoria - a.sabedoria ||
        Number(a.npc) - Number(b.npc) ||
        a.id.localeCompare(b.id),
    )
    .map((p, i) => ({ ...p, position: i + 1 }));
  return ranked.filter((r) => r.position <= TABLE_ROWS || r.id === you);
}
