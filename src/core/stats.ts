import { addDays, learningDayKey, learningDayStart } from './time';
import { importance } from './priority';
import { isNew, retrievability } from './scheduler';
import type { ReviewLogEntry, SchedCard } from './types';

/** §5: weekly rhythm “5 of 7” instead of a streak. */
export const WEEK_TARGET_DAYS = 5;

export interface WeekRhythm {
  /** Monday … Sunday of the current week (learning days). */
  days: boolean[];
  /** Days of this week still ahead (shown open, not as missed). */
  future: boolean[];
  count: number;
}

/** Monday 04:00 of the learning week `d` belongs to. */
export function learningWeekStart(d: Date): Date {
  const day = learningDayStart(d);
  const offset = (day.getDay() + 6) % 7; // Monday = 0
  return addDays(day, -offset);
}

/**
 * The calendar week (Mon–Sun), not a rolling window: every Monday is a fresh start
 * (Dai, Milkman & Riis 2014) – a weak week does not hang over the next seven days – and
 * within the week the count climbs towards 5 (goal gradient).
 */
export function weekRhythm(activeDays: ReadonlySet<string>, now: Date): WeekRhythm {
  const monday = learningWeekStart(now);
  const today = learningDayKey(now);
  const days: boolean[] = [];
  const future: boolean[] = [];
  let past = true;
  for (let i = 0; i < 7; i++) {
    const key = learningDayKey(addDays(monday, i));
    days.push(activeDays.has(key));
    future.push(!past);
    if (key === today) past = false;
  }
  return { days, future, count: days.filter(Boolean).length };
}

/** The decks learned on each day of this week (Mon–Sun). A day ends at 4:00, like everywhere. */
export function weekDecks(logs: ReadonlyArray<Pick<ReviewLogEntry, 'deckId' | 'review'>>, now: Date): Set<string>[] {
  const monday = learningWeekStart(now);
  const keys = Array.from({ length: 7 }, (_, i) => learningDayKey(addDays(monday, i)));
  const days = keys.map(() => new Set<string>());
  for (const l of logs) days[keys.indexOf(learningDayKey(l.review))]?.add(l.deckId);
  return days;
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
    const weight = importance(c.weight);
    sum += weight * (isNew(c.fsrs) ? 0 : retrievability(c.fsrs, at));
    w += weight;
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
