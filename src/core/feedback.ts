import { Rating, State, retrievability, type Grade } from './scheduler';
import type { FsrsCard } from './types';

/**
 * Hypercorrection (Butterfield & Metcalfe 2001): errors on things one was sure about are
 * corrected especially well once the right answer is looked at closely. A miss on a card the
 * model expected to be recalled (R ≥ this) is such a surprise.
 */
export const SURPRISE_MIN_R = 0.85;

/** `before` is the card as it was shown (before the rating). */
export function isSurprisingMiss(before: FsrsCard, grade: Grade, at: Date): boolean {
  return grade === Rating.Again && before.state === State.Review && retrievability(before, at) >= SURPRISE_MIN_R;
}
