import { createEmptyCard, fsrs, Rating, State, type Grade } from 'ts-fsrs';
import type { FsrsCard } from './types';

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

/** R at `at`, straight from ts-fsrs (0 for new cards). */
export function retrievability(c: FsrsCard, at: Date): number {
  return scheduler.get_retrievability(c, at, false);
}

/** Rate a card at the real current time (§2: time is always real). */
export function rate(c: FsrsCard, grade: Grade, now: Date) {
  return scheduler.next(c, now, grade);
}
