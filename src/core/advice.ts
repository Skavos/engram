import { DAILY_MINUTES_MAX, DAILY_MINUTES_MIN, DEFAULT_DAILY_MINUTES } from './goal';

/**
 * How many minutes a day to recommend: the least that comes close to what the longest day would reach.
 * Above that every minute brings little, below it something is given away. How close this comes to what
 * is really needed: docs/UX-PRUEFUNG.md.
 */
export const ENOUGH = 0.03;
/**
 * At most this much above what is usual now: goals that follow what one really does, in small steps, are
 * reached more often than one high fixed goal (Adams et al. 2017).
 */
export const STEP_UP = 10;

const MINUTES_STEP = 5;

export interface Advice {
  minutes: number;
  /** More than this would bring next to nothing. False: more would help, but not in one step. */
  enough: boolean;
}

/** `recall`: expected recall on the exam day with so many minutes a day. `usual`: minutes per learning day so far. */
export function adviseMinutes(recall: (minutes: number) => number, usual: number | null): Advice {
  const target = recall(DAILY_MINUTES_MAX) - ENOUGH;
  const base = Math.max(DEFAULT_DAILY_MINUTES, Math.round((usual ?? 0) / MINUTES_STEP) * MINUTES_STEP);
  const limit = Math.min(DAILY_MINUTES_MAX, base + STEP_UP);
  for (let m = DAILY_MINUTES_MIN; m <= limit; m += MINUTES_STEP) if (recall(m) >= target) return { minutes: m, enough: true };
  return { minutes: limit, enough: false };
}
