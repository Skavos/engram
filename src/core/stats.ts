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
