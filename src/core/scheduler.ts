import { checkParameters, createEmptyCard, fsrs, migrateParameters, Rating, State, type Grade, type ReviewLog } from 'ts-fsrs';
import type { FsrsCard } from './types';
import { DAY_MS, learningDayStart } from './time';

/** §3.1: ts-fsrs, request_retention = 0.9, no fitting in the app. */
export const REQUEST_RETENTION = 0.9;

/**
 * Default parameters unless own ones were imported (e.g. optimised in Anki, §10).
 * `let` on purpose: ES modules see the re-configured instance everywhere.
 */
export let scheduler = fsrs({ request_retention: REQUEST_RETENTION });

export function configureScheduler(w?: readonly number[]): void {
  scheduler = fsrs({ request_retention: REQUEST_RETENTION, ...(w ? { w: migrateParameters(w) } : {}) });
}

/** Number of parameters per FSRS version that ts-fsrs can take (older ones are migrated). */
const PARAM_COUNTS = [17, 19, 21];

/**
 * Reads parameters as Anki shows them ("0.1018, 0.6116, …"). Accepts FSRS-4.5/5/6
 * (17/19/21 values); returns them migrated to FSRS-6.
 */
export function parseWeights(text: string): { ok: true; w: number[] } | { ok: false; error: string } {
  const parts = text
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const nums = parts.map(Number);
  if (nums.length === 0) return { ok: false, error: 'Bitte die Zahlen aus Anki einfügen.' };
  if (nums.some((n) => !Number.isFinite(n))) return { ok: false, error: 'Nur Zahlen, getrennt durch Kommas.' };
  if (!PARAM_COUNTS.includes(nums.length)) {
    return { ok: false, error: `Das sind ${nums.length} Zahlen, Anki zeigt 17, 19 oder 21.` };
  }
  try {
    checkParameters(nums);
    return { ok: true, w: migrateParameters(nums) };
  } catch {
    return { ok: false, error: 'Diese Werte passen nicht zu FSRS.' };
  }
}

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

/**
 * Cards still being learned go first, as in Anki: 0 = left at „Noch nicht“, 1 = known only once so far,
 * 2 = everything else. Known once is enough only if the card is back soon.
 */
export function learningRank(c: FsrsCard): 0 | 1 | 2 {
  return !isShortTerm(c) ? 2 : c.learning_steps === 0 ? 0 : 1;
}

/** The memory of a card as it was before the review in `log` (ts-fsrs keeps the date of the review before in `due`). */
export function memoryBefore(c: FsrsCard, log: Pick<ReviewLog, 'state' | 'stability' | 'difficulty' | 'due'>): FsrsCard {
  return { ...c, state: log.state, stability: log.stability, difficulty: log.difficulty, last_review: log.state === State.New ? undefined : log.due };
}

/**
 * Intervals of days are due for the whole learning day, not from the same time of day on: after an
 * evening session, tomorrow's cards are there in the morning. Steps of minutes keep their time.
 */
export function isDue(c: FsrsCard, now: Date): boolean {
  if (c.state === State.New) return false;
  return (isShortTerm(c) ? c.due : learningDayStart(c.due)).getTime() <= now.getTime();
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

export function atReviewTime(c: FsrsCard, now: Date): FsrsCard {
  // The phone's clock was ahead once: ts-fsrs refuses a review before the last one.
  const ahead = !!c.last_review && new Date(c.last_review).getTime() > now.getTime();
  return ahead ? { ...c, last_review: now } : c;
}

/** Rate a card at the real current time (§2: time is always real). */
export function rate(c: FsrsCard, grade: Grade, now: Date) {
  return scheduler.next(atReviewTime(c, now), now, grade);
}
