import { DAILY_MINUTES_MAX, DAILY_MINUTES_MIN, DEFAULT_DAILY_MINUTES } from './goal';

/**
 * How many minutes a day are needed: the least that comes close to what the longest day would reach.
 * Above that every minute brings next to nothing. Rather a little more than too little, because whoever
 * forgets faster than FSRS expects needs more than it says: docs/UX-PRUEFUNG.md.
 */
export const ENOUGH = 0.01;
/**
 * At most this much above what is usual now: goals that follow what one really does, in small steps, are
 * reached more often than one high fixed goal (Adams et al. 2017).
 */
export const STEP_UP = 10;
/** Recall never asks for more a day than this by itself (the learner's own limit); by hand up to 60 can be chosen. */
export const AUTO_MAX = 45;

const MINUTES_STEP = 5;

export interface Advice {
  minutes: number;
  /** More than this would bring next to nothing. False: more would help, but it is a big step or over the limit. */
  enough: boolean;
}

/** Less than this is no reason to change the minutes downwards: they would go up and down every day. */
const LESS = 10;

/** The minutes for the next day: more as soon as more is needed, less only if clearly less would do. */
export function followAdvice(minutes: number, advised: number | null): number {
  return Math.min(AUTO_MAX, advised !== null && (advised > minutes || advised <= minutes - LESS) ? advised : minutes);
}

/** `recall`: expected recall on the exam day with so many minutes a day. `usual`: minutes per learning day so far. */
export function adviseMinutes(recall: (minutes: number) => number, usual: number | null): Advice {
  const target = recall(DAILY_MINUTES_MAX) - ENOUGH;
  const base = Math.max(DEFAULT_DAILY_MINUTES, Math.round((usual ?? 0) / MINUTES_STEP) * MINUTES_STEP);
  const limit = Math.min(AUTO_MAX, base + STEP_UP);
  for (let m = DAILY_MINUTES_MIN; m <= limit; m += MINUTES_STEP) if (recall(m) >= target) return { minutes: m, enough: true };
  return { minutes: limit, enough: false };
}
