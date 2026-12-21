import { calendarDaysBetween } from './time';
import { Rating, isNew, retrievability, scheduler, type Grade } from './scheduler';
import type { FsrsCard, SchedCard } from './types';

/**
 * How a review today is expected to go. For learned cards P(recall) = R(now)
 * (FSRS' own prediction); a recalled card is split over Hard/Good/Easy.
 * New cards have no memory yet, so a fixed prior for the first rating is used.
 */
const SPLIT_GIVEN_RECALL: ReadonlyArray<[Grade, number]> = [
  [Rating.Hard, 0.15],
  [Rating.Good, 0.75],
  [Rating.Easy, 0.1],
];
const FIRST_RATING_PRIOR: ReadonlyArray<[Grade, number]> = [
  [Rating.Again, 0.3],
  [Rating.Hard, 0.15],
  [Rating.Good, 0.45],
  [Rating.Easy, 0.1],
];

export function ratingDistribution(c: FsrsCard, now: Date): ReadonlyArray<[Grade, number]> {
  if (isNew(c)) return FIRST_RATING_PRIOR;
  const r = retrievability(c, now);
  return [[Rating.Again, 1 - r], ...SPLIT_GIVEN_RECALL.map(([g, p]) => [g, p * r] as [Grade, number])];
}

/** R on exam day if the card is not reviewed again (never-seen cards: 0). */
export function examRetentionWithoutReview(c: FsrsCard, exam: Date): number {
  return isNew(c) ? 0 : retrievability(c, exam);
}

/** E[R on exam day | reviewed today], follow-up states from `scheduler.repeat()`. */
export function expectedExamRetentionIfReviewed(c: FsrsCard, now: Date, exam: Date): number {
  const preview = scheduler.repeat(c, now);
  let expected = 0;
  for (const [grade, p] of ratingDistribution(c, now)) {
    expected += p * retrievability(preview[grade].card, exam);
  }
  return expected;
}

/** §3.3: gain = weight · (E[R_exam | heute wiederholt] − R_exam ohne Wiederholung). */
export function examGain(card: Pick<SchedCard, 'weight' | 'fsrs'>, now: Date, exam: Date): number {
  return (
    card.weight *
    (expectedExamRetentionIfReviewed(card.fsrs, now, exam) - examRetentionWithoutReview(card.fsrs, exam))
  );
}

/** Weight-3 new cards must be introduced at least this many days before the exam. */
export const W3_INTRO_LEAD_DAYS = 5;
/** In the last N days, cards already safe for the exam are skipped. */
export const FINAL_DAYS = 3;
export const FINAL_DAYS_SAFE_R = 0.94;

export interface ExamOrderOptions {
  /** Cards per day the learner realistically does – used to schedule the weight-3 deadline. */
  dailyTarget: number;
}

/**
 * §3.3: order due + new cards for a deck with an exam date.
 * Expects only eligible candidates (due or new, not suspended).
 */
export function orderByExamPriority<C extends SchedCard>(
  candidates: readonly C[],
  now: Date,
  exam: Date,
  opts: ExamOrderOptions,
): C[] {
  const daysLeft = calendarDaysBetween(now, exam);

  let pool = candidates.slice();
  if (daysLeft <= FINAL_DAYS) {
    pool = pool.filter((c) => isNew(c.fsrs) || retrievability(c.fsrs, exam) < FINAL_DAYS_SAFE_R);
  }

  const gain = new Map<string, number>();
  for (const c of pool) gain.set(c.id, examGain(c, now, exam));
  const byGain = (a: C, b: C) =>
    (gain.get(b.id) ?? 0) - (gain.get(a.id) ?? 0) || a.createdAt.getTime() - b.createdAt.getTime();

  // Weight-3 deadline: once the remaining days before (exam − 5) only just suffice to
  // introduce every remaining weight-3 card, they jump the queue. One day of slack.
  const w3New = pool.filter((c) => c.weight === 3 && isNew(c.fsrs));
  const introDaysLeft = daysLeft - W3_INTRO_LEAD_DAYS; // days incl. today on which intro is still in time
  const daysNeeded = Math.ceil(w3New.length / Math.max(1, opts.dailyTarget));
  const forceW3 = w3New.length > 0 && introDaysLeft <= daysNeeded + 1;

  if (!forceW3) return pool.sort(byGain);
  const forced = new Set(w3New.map((c) => c.id));
  return [...w3New.sort(byGain), ...pool.filter((c) => !forced.has(c.id)).sort(byGain)];
}
