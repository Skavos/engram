import { DAILY_MINUTES_MAX, DAILY_MINUTES_MIN } from './goal';

/**
 * Whether a longer day would help: the least minutes that come close to what the longest day would reach.
 * Above that every minute brings next to nothing. Little tolerance, because whoever forgets faster than
 * FSRS expects needs more than it says: docs/UX-PRUEFUNG.md.
 */
export const ENOUGH = 0.01;

const MINUTES_STEP = 5;

/** `recall`: expected recall on the exam day if at most so many minutes a day are learned. */
export function neededMinutes(recall: (minutes: number) => number): number {
  const target = recall(DAILY_MINUTES_MAX) - ENOUGH;
  for (let m = DAILY_MINUTES_MIN; m < DAILY_MINUTES_MAX; m += MINUTES_STEP) if (recall(m) >= target) return m;
  return DAILY_MINUTES_MAX;
}
