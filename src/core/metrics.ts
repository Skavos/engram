import { activeTime, CARD_TIME_CAP_MS, cardsDone } from './goal';
import { WEEK_TARGET_DAYS } from './stats';
import { isNew, Rating } from './scheduler';
import { addDays, learningDayKey, learningDayStart, learningDaysBetween } from './time';
import type { Card, ReviewLogEntry } from './types';
import { judgedAnswers } from './why';

/**
 * „Auswertung“ (UX-Leitfaden §7): a few honest numbers from the own review log, all local.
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
  /** The first answer to each learned card on each later learning day, last 4 weeks (core/why). */
  recall: { rate: number; n: number; expected: number; verdict: RecallVerdict } | null;
  /** Learning days per week, averaged over the weeks the log covers (max 4). Null under a week. */
  daysPerWeek: number | null;
  /** Mean learning minutes and cards per learning day. */
  minutesPerDay: number | null;
  cardsPerDay: number | null;
  /** Learning days, and on how many of them today's limit would have been reached. */
  days: number;
  fullDays: number;
  /** Learning time per card, with every time it came back in the round. */
  msPerCard: number | null;
  /** Answers that took longer than counts (the phone lay open), and how long they took in all. */
  breaks: { n: number; ms: number };
  /** Share of learned, active cards that keep slipping. */
  leechShare: number | null;
}

type BalanceLog = Pick<ReviewLogEntry, 'cardId' | 'sessionId' | 'review' | 'rating' | 'state' | 'durationMs' | 'due' | 'stability'>;
type BalanceCard = Pick<Card, 'id' | 'fsrs' | 'suspended' | 'freshSince' | 'topic'>;

/** Few answers scatter: only a difference that chance rarely makes (two standard errors) counts. */
export function recallVerdict(rate: number, expected: number, n = Infinity): RecallVerdict {
  const margin = Math.max(RECALL_TOLERANCE, 2 * Math.sqrt((expected * (1 - expected)) / n));
  if (rate < expected - margin) return 'low';
  if (rate > expected + margin) return 'high';
  return 'ok';
}

/** The answers of each learning day, the first day first. */
export function byLearningDay<L extends Pick<ReviewLogEntry, 'review'>>(logs: readonly L[]): Map<string, L[]> {
  const byDay = new Map<string, L[]>();
  for (const l of [...logs].sort((a, b) => a.review.getTime() - b.review.getTime())) {
    const k = learningDayKey(l.review);
    byDay.set(k, [...(byDay.get(k) ?? []), l]);
  }
  return byDay;
}

export function breaksOf(logs: ReadonlyArray<Pick<ReviewLogEntry, 'durationMs'>>): { n: number; ms: number } {
  const long = logs.flatMap((l) => (l.durationMs !== undefined && l.durationMs > CARD_TIME_CAP_MS ? [l.durationMs] : []));
  return { n: long.length, ms: long.reduce((a, b) => a + b, 0) };
}

export function learningBalance(
  logs: readonly BalanceLog[],
  cards: readonly BalanceCard[],
  now: Date,
  cpm: number,
  slipping: ReadonlyMap<string, number> = new Map(),
  maxCards = Infinity,
): LearningBalance {
  const since = learningDayStart(addDays(now, -(BALANCE_DAYS - 1)));
  const recent = logs.filter((l) => l.review >= since && l.review <= now && (l.rating !== Rating.Manual || !!l.durationMs));

  // The same answers as in „Woran hakt es?“, or the two could contradict each other.
  const reviews = judgedAnswers(logs, cards, now);
  const n = reviews.length;
  const rate = reviews.filter((a) => a.known).length / n;
  const expected = reviews.reduce((sum, a) => sum + a.expected, 0) / n;
  const recall = n >= MIN_RECALL_SAMPLES ? { rate, n, expected, verdict: recallVerdict(rate, expected, n) } : null;

  const byDay = byLearningDay(recent);
  const first = recent.reduce<Date | undefined>((m, l) => (!m || l.review < m ? l.review : m), undefined);
  const span = first ? Math.min(BALANCE_DAYS, learningDaysBetween(first, now) + 1) : 0;
  const daysPerWeek = span >= 7 ? (byDay.size * 7) / span : null;
  const perDay = [...byDay.values()].map((l) => cardsDone(l));
  const done = perDay.reduce((a, b) => a + b, 0);
  const ms = activeTime(recent.map((l) => l.durationMs), cpm);

  const learned = cards.filter((c) => !c.suspended && !isNew(c.fsrs));
  const leechShare = learned.length > 0 ? learned.filter((c) => slipping.has(c.id)).length / learned.length : null;

  return {
    recall,
    daysPerWeek,
    minutesPerDay: byDay.size ? ms / byDay.size / 60_000 : null,
    cardsPerDay: byDay.size ? done / byDay.size : null,
    days: byDay.size,
    fullDays: perDay.filter((n) => n >= maxCards).length,
    msPerCard: done ? ms / done : null,
    breaks: breaksOf(recent),
    leechShare,
  };
}

/** A learning day less than the goal is no reason yet. */
const FEW_DAYS = WEEK_TARGET_DAYS - 1;

export type Overall = 'early' | 'days' | 'recall' | 'amount' | 'fine';

/** What would help most, over all decks. `short`: more cards a day would clearly bring more. */
export function overall(b: LearningBalance, short: boolean): Overall {
  if (!b.recall || b.daysPerWeek === null) return 'early';
  if (b.daysPerWeek < FEW_DAYS) return 'days';
  if (b.recall.verdict === 'low') return 'recall';
  return short ? 'amount' : 'fine';
}
