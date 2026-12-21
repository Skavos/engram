import type { ReviewLogEntry } from './types';
import { DAY_MS } from './time';

/**
 * Automatic re-fitting of the FSRS parameters on the learner's own reviews (§10).
 * Pure decisions live here; the optimiser itself (official fsrs-rs build) runs in a worker.
 */

/** Below this, own data says less than the imported/default parameters. */
export const OPTIMIZE_MIN_REVIEWS = 1000;
/** Re-fit at most monthly … */
export const OPTIMIZE_EVERY_DAYS = 30;
/** … and only when enough new reviews came in since the last fit. */
export const OPTIMIZE_MIN_NEW_REVIEWS = 200;
/** After a failed attempt (e.g. offline), try again a day later. */
export const OPTIMIZE_RETRY_DAYS = 1;

export interface OptimizeState {
  /** When the parameters were last fitted here (adopted or kept). */
  fsrsOptimizedAt?: Date;
  /** Review count at that time. */
  fsrsOptimizedReviews?: number;
  /** Last attempt, successful or not. */
  fsrsOptimizeTriedAt?: Date;
}

export type OptimizeDecision =
  | { due: true }
  | { due: false; reason: 'too-few'; missing: number }
  | { due: false; reason: 'recent' | 'few-new' | 'retry-later' };

export function optimizeDue(reviews: number, s: OptimizeState, now: Date): OptimizeDecision {
  if (reviews < OPTIMIZE_MIN_REVIEWS) return { due: false, reason: 'too-few', missing: OPTIMIZE_MIN_REVIEWS - reviews };
  if (s.fsrsOptimizeTriedAt && now.getTime() - s.fsrsOptimizeTriedAt.getTime() < OPTIMIZE_RETRY_DAYS * DAY_MS) {
    return { due: false, reason: 'retry-later' };
  }
  if (!s.fsrsOptimizedAt) return { due: true };
  if (now.getTime() - s.fsrsOptimizedAt.getTime() < OPTIMIZE_EVERY_DAYS * DAY_MS) return { due: false, reason: 'recent' };
  if (reviews - (s.fsrsOptimizedReviews ?? 0) < OPTIMIZE_MIN_NEW_REVIEWS) return { due: false, reason: 'few-new' };
  return { due: true };
}

/** Rated reviews only (ts-fsrs Rating 1–4); manual entries (0) are not memory data. */
export function countsAsReview(l: Pick<ReviewLogEntry, 'rating'>): boolean {
  return l.rating >= 1 && l.rating <= 4;
}

/**
 * Review logs in the CSV format the official optimiser reads (Anki revlog):
 * card_id, review_time (ms), review_rating (1–4), review_state (ts-fsrs State before the review),
 * review_duration (ms).
 */
export function toRevlogCsv(logs: ReadonlyArray<Pick<ReviewLogEntry, 'cardId' | 'review' | 'rating' | 'state' | 'durationMs'>>): string {
  const rows = logs
    .filter(countsAsReview)
    .map((l) => ({ t: new Date(l.review).getTime(), l }))
    .sort((a, b) => a.t - b.t)
    .map(({ t, l }) => `${csvId(l.cardId)},${t},${l.rating},${l.state},${Math.max(0, Math.round(l.durationMs ?? 0))}`);
  return ['card_id,review_time,review_rating,review_state,review_duration', ...rows].join('\n');
}

/** Card ids are uuids – quote defensively, CSV-safe. */
function csvId(id: string): string {
  return /^[\w-]+$/.test(id) ? id : `"${id.replace(/"/g, '""')}"`;
}

/** Adopt new parameters only when they describe the own forgetting better (lower log loss). */
export function shouldAdopt(current: { logLoss: number }, fitted: { logLoss: number }): boolean {
  return Number.isFinite(fitted.logLoss) && fitted.logLoss < current.logLoss - 1e-6;
}
