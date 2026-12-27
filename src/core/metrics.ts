import { activeTime } from './goal';
import { isNew, Rating, scheduler, State } from './scheduler';
import { addDays, DAY_MS, learningDayKey, learningDayStart, learningDaysBetween } from './time';
import type { Card, ReviewLogEntry } from './types';

/**
 * „Lernbilanz“ (UX-Leitfaden §7): a few honest numbers from the own review log, all local.
 * They show competence (self-determination theory) and expose the fluency illusion: how often
 * is a card really recalled – compared with what FSRS expected for exactly these reviews? Not compared
 * with the goal of 90 %: that only holds for cards that were due, and going through a whole deck
 * would look like „too easy“ no matter how well the intervals fit.
 */
export const BALANCE_DAYS = 28;
/** Below this many reviews the recall rate is mostly noise. */
export const MIN_RECALL_SAMPLES = 30;
/** Recall within the expected rate ± this counts as well calibrated. */
export const RECALL_TOLERANCE = 0.03;

export type RecallVerdict = 'low' | 'ok' | 'high';

export interface LearningBalance {
  /** Recall on reviews of learned cards (state Review) on a later learning day, last 4 weeks. */
  recall: { rate: number; n: number; expected: number; verdict: RecallVerdict } | null;
  /** Learning days per week, averaged over the weeks the log covers (max 4). Null under a week. */
  daysPerWeek: number | null;
  /** Mean learning minutes per learning day. */
  minutesPerDay: number | null;
  /** Share of learned, active cards that keep slipping. */
  leechShare: number | null;
}

type BalanceLog = Pick<ReviewLogEntry, 'review' | 'rating' | 'state' | 'durationMs' | 'due' | 'stability'>;
type BalanceCard = Pick<Card, 'id' | 'fsrs' | 'suspended'>;

export function recallVerdict(rate: number, expected: number): RecallVerdict {
  if (rate < expected - RECALL_TOLERANCE) return 'low';
  if (rate > expected + RECALL_TOLERANCE) return 'high';
  return 'ok';
}

/** Days since the review before; ts-fsrs keeps that date in `due`. */
const gapDays = (l: BalanceLog) => (l.review.getTime() - new Date(l.due).getTime()) / DAY_MS;

function durationsByDay(logs: readonly BalanceLog[]): Map<string, Array<number | undefined>> {
  const byDay = new Map<string, Array<number | undefined>>();
  for (const l of logs) {
    const k = learningDayKey(l.review);
    byDay.set(k, [...(byDay.get(k) ?? []), l.durationMs]);
  }
  return byDay;
}

const meanMinutes = (byDay: Map<string, Array<number | undefined>>, cpm: number) =>
  byDay.size > 0 ? [...byDay.values()].reduce((t, d) => t + activeTime(d, cpm), 0) / byDay.size / 60_000 : null;

/** Days looked back at for how much is learned at the moment. */
export const USUAL_DAYS = 14;
const MIN_USUAL_DAYS = 3;

/** Mean minutes per learning day lately, without today, which is not over yet. Null: too few days. */
export function usualMinutes(logs: readonly BalanceLog[], now: Date, cpm: number): number | null {
  const [from, to] = [learningDayStart(addDays(now, -USUAL_DAYS)), learningDayStart(now)];
  const byDay = durationsByDay(logs.filter((l) => l.review >= from && l.review < to && (l.rating !== Rating.Manual || !!l.durationMs)));
  return byDay.size >= MIN_USUAL_DAYS ? meanMinutes(byDay, cpm) : null;
}

export function learningBalance(
  logs: readonly BalanceLog[],
  cards: readonly BalanceCard[],
  now: Date,
  cpm: number,
  slipping: ReadonlyMap<string, number> = new Map(),
): LearningBalance {
  const since = learningDayStart(addDays(now, -(BALANCE_DAYS - 1)));
  const recent = logs.filter((l) => l.review >= since && l.review <= now && (l.rating !== Rating.Manual || !!l.durationMs));

  // Reviews from Anki come without the stability they were planned with, so they say nothing here.
  const reviews = recent.filter((l) => l.state === State.Review && l.rating !== Rating.Manual && l.stability > 0 && learningDaysBetween(new Date(l.due), l.review) > 0);
  const rate = reviews.filter((l) => l.rating !== Rating.Again).length / reviews.length;
  const expected = reviews.reduce((sum, l) => sum + scheduler.forgetting_curve(gapDays(l), l.stability), 0) / reviews.length;
  const recall = reviews.length >= MIN_RECALL_SAMPLES ? { rate, n: reviews.length, expected, verdict: recallVerdict(rate, expected) } : null;

  const byDay = durationsByDay(recent);
  const first = recent.reduce<Date | undefined>((m, l) => (!m || l.review < m ? l.review : m), undefined);
  const span = first ? Math.min(BALANCE_DAYS, learningDaysBetween(first, now) + 1) : 0;
  const daysPerWeek = span >= 7 ? (byDay.size * 7) / span : null;
  const minutesPerDay = meanMinutes(byDay, cpm);

  const learned = cards.filter((c) => !c.suspended && !isNew(c.fsrs));
  const leechShare = learned.length > 0 ? learned.filter((c) => slipping.has(c.id)).length / learned.length : null;

  return { recall, daysPerWeek, minutesPerDay, leechShare };
}
