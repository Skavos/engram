import { addDays, learningDayKey, learningDayStart } from './time';
import { isNew, retrievability } from './scheduler';
import type { SchedCard } from './types';

/** §5: weekly rhythm “5 of 7” instead of a streak. */
export const WEEK_TARGET_DAYS = 5;

export function weekRhythm(activeDays: ReadonlySet<string>, now: Date): { days: boolean[]; count: number } {
  const days: boolean[] = [];
  for (let i = 6; i >= 0; i--) days.push(activeDays.has(learningDayKey(addDays(now, -i))));
  return { days, count: days.filter(Boolean).length };
}

/** Weighted mean R at `at` over active cards. New cards count as 0 if `includeNew`. */
export function meanRetention(
  cards: readonly Pick<SchedCard, 'weight' | 'fsrs' | 'suspended'>[],
  at: Date,
  includeNew: boolean,
): number | null {
  let sum = 0;
  let w = 0;
  for (const c of cards) {
    if (c.suspended) continue;
    if (isNew(c.fsrs) && !includeNew) continue;
    sum += c.weight * (isNew(c.fsrs) ? 0 : retrievability(c.fsrs, at));
    w += c.weight;
  }
  return w === 0 ? null : sum / w;
}

/** Number of learned cards that will be due by the end of tomorrow's learning day. */
export function dueByEndOfTomorrow(cards: readonly Pick<SchedCard, 'fsrs' | 'suspended'>[], now: Date): number {
  const until = learningDayStart(addDays(now, 2)).getTime();
  return cards.filter((c) => !c.suspended && !isNew(c.fsrs) && c.fsrs.due.getTime() < until).length;
}

/** Stability from which a card counts as „sicher gelernt“ (Anki's „mature“: ≥ 21 days). */
export const SECURE_STABILITY_DAYS = 21;

/** … and that are still recalled with at least this probability right now. */
export const SECURE_MIN_R = 0.8;

/**
 * Cards that sit firmly in long-term memory *and* are recalled now. Grows with learning; after a
 * long pause it honestly drops (R falls), but it does not flicker with every slightly late card.
 */
export function securedCount(cards: readonly Pick<SchedCard, 'fsrs' | 'suspended'>[], now: Date): number {
  return cards.filter(
    (c) =>
      !c.suspended &&
      !isNew(c.fsrs) &&
      c.fsrs.stability >= SECURE_STABILITY_DAYS &&
      retrievability(c.fsrs, now) >= SECURE_MIN_R,
  ).length;
}
