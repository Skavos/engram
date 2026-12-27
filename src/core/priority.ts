import { addMs, calendarDaysBetween, dayKey, examMoment } from './time';
import { atReviewTime, Rating, isNew, learningRank, retrievability, scheduler, type Grade } from './scheduler';
import type { FsrsCard, SchedCard, Weight } from './types';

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
  const preview = scheduler.repeat(atReviewTime(c, now), now);
  let expected = 0;
  for (const [grade, p] of ratingDistribution(c, now)) {
    expected += p * retrievability(preview[grade].card, exam);
  }
  return expected;
}

/**
 * How much more a card counts: 1 / 1.5 / 2 for „Normal“ / „Wichtig“ / „Sehr wichtig“ (§10). With the
 * plain 1 / 2 / 3, very important cards took up to four times the reviews when time was short, and
 * normal ones paid for it with far more recall than the important ones gained.
 */
export function importance(weight: Weight): number {
  return (weight + 1) / 2;
}

/** §3.3: gain = importance · (E[R_exam | heute wiederholt] − R_exam ohne Wiederholung). */
export function examGain(card: Pick<SchedCard, 'weight' | 'fsrs'>, now: Date, exam: Date): number {
  return (
    importance(card.weight) *
    (expectedExamRetentionIfReviewed(card.fsrs, now, exam) - examRetentionWithoutReview(card.fsrs, exam))
  );
}

/** Weight-3 new cards must be introduced at least this many days before the exam. */
export const W3_INTRO_LEAD_DAYS = 5;
/** In the last N days, cards already safe for the exam are skipped. */
export const FINAL_DAYS = 3;
export const FINAL_DAYS_SAFE_R = 0.94;

/** With fewer answers than this per new card left before the exam, cards being learned no longer go first. */
const ANSWERS_PER_NEW = 3;

export interface ExamOrderOptions {
  /** Cards per day the learner realistically does – used to schedule the weight-3 deadline. */
  dailyTarget: number;
}

/**
 * §3.3: order due + new cards for a deck with an exam date.
 * Expects only eligible candidates (due or new, not suspended).
 * Cards still being learned go before the rest (`learningRank`). By gain alone they waited until the last new
 * card had been introduced, since soon after an answer a repetition adds little by the numbers.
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

  // Far more new cards than time: known once has to do then, or many would never be seen at all.
  const crowded = pool.filter((c) => isNew(c.fsrs)).length * ANSWERS_PER_NEW > opts.dailyTarget * daysLeft;

  // Missed cards, then very important ones that must be introduced now, then the others being learned.
  const rank = (c: C) => {
    if (forceW3 && c.weight === 3 && isNew(c.fsrs)) return 0.5;
    const r = learningRank(c.fsrs);
    return crowded && r === 1 ? 2 : r;
  };
  return pool.sort((a, b) => rank(a) - rank(b) || byGain(a, b));
}

/* ---------- Endspurt (agreed exception to §3.7, last 2 days before an exam) ---------- */

/** Within this many calendar days before the exam, cards may come back the same day. */
export const FINAL_SPRINT_DAYS = 2;
/** A card is not shown again sooner than this (spacing even in the final sprint). */
export const FINAL_MIN_GAP_MS = 5 * 60_000;

/**
 * The moment to optimise for. On the exam day itself the exam is treated as
 * "in one hour" until the day ends, so a last morning round still works.
 */
export function examTarget(examDate: string | undefined, now: Date): Date | null {
  const m = examMoment(examDate);
  if (!m) return null;
  if (m.getTime() > now.getTime()) return m;
  if (dayKey(m) === dayKey(now)) return addMs(now, 60 * 60_000);
  return null;
}

export function isFinalSprint(now: Date, exam: Date): boolean {
  return exam.getTime() > now.getTime() && calendarDaysBetween(now, exam) <= FINAL_SPRINT_DAYS;
}

/**
 * Final sprint: every active card is a candidate – due or not, already answered today
 * or not – as long as its R on exam day is below 0.94. Sorted by gain.
 */
export function orderFinalSprint<C extends SchedCard>(cards: readonly C[], now: Date, exam: Date): C[] {
  const pool = cards.filter((c) => {
    if (c.suspended) return false;
    if (isNew(c.fsrs)) return true;
    const last = c.fsrs.last_review ? new Date(c.fsrs.last_review).getTime() : 0;
    if (now.getTime() - last < FINAL_MIN_GAP_MS) return false;
    return retrievability(c.fsrs, exam) < FINAL_DAYS_SAFE_R;
  });
  const gain = new Map(pool.map((c) => [c.id, examGain(c, now, exam)] as const));
  return pool.sort(
    (a, b) => (gain.get(b.id) ?? 0) - (gain.get(a.id) ?? 0) || a.createdAt.getTime() - b.createdAt.getTime(),
  );
}
