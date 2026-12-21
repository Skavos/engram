import { createEmptyCard, fsrs, Rating, State, type Grade } from 'ts-fsrs';
import type { FsrsCard } from './types';
import { DAY_MS } from './time';

/** §3.1: ts-fsrs with default parameters, request_retention = 0.9, no fitting. */
export const REQUEST_RETENTION = 0.9;

export const scheduler = fsrs({ request_retention: REQUEST_RETENTION });

export { Rating, State };
export type { Grade };

/** §3.2 – 2 große Buttons + 2 dezente Chips. */
export const GRADES = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const satisfies Record<string, Grade>;

export function newFsrsCard(now: Date): FsrsCard {
  return createEmptyCard(now);
}

export function isNew(c: FsrsCard): boolean {
  return c.state === State.New;
}

/** Learning/relearning cards live on minute-scale steps; day-granular R says little about them. */
export function isShortTerm(c: FsrsCard): boolean {
  return c.state === State.Learning || c.state === State.Relearning;
}

export function isDue(c: FsrsCard, now: Date): boolean {
  return c.state !== State.New && c.due.getTime() <= now.getTime();
}

/**
 * R at `at` from ts-fsrs' forgetting curve (0 for new cards).
 * Uses the real elapsed time in fractional days – `get_retrievability` floors to whole
 * days, which makes R meaningless for horizons under 24 h (e.g. an exam tomorrow morning).
 * For whole days both are identical (see tests).
 */
export function retrievability(c: FsrsCard, at: Date): number {
  if (c.state === State.New || !c.last_review) return 0;
  const days = Math.max(0, (at.getTime() - new Date(c.last_review).getTime()) / DAY_MS);
  return scheduler.forgetting_curve(days, c.stability);
}

/** Rate a card at the real current time (§2: time is always real). */
export function rate(c: FsrsCard, grade: Grade, now: Date) {
  return scheduler.next(c, now, grade);
}
