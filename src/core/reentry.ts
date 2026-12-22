import { addDays, learningDaysBetween } from './time';
import { importance } from './priority';
import { retrievability } from './scheduler';
import type { SchedCard } from './types';

/** §3.5: a pause of at least this many days triggers the gentle re-entry. */
export const REENTRY_PAUSE_DAYS = 3;
export const REENTRY_WARMUP = 5;
export const REENTRY_HINT = 'Willkommen zurück, wir starten leicht.';

export function isReentry(lastActiveAt: Date | undefined, now: Date): boolean {
  if (!lastActiveAt) return false;
  return learningDaysBetween(lastActiveAt, now) >= REENTRY_PAUSE_DAYS;
}

/** Weighted retrievability lost over the next 24 h if the card is not reviewed. */
export function weightedDayLoss(card: Pick<SchedCard, 'weight' | 'fsrs'>, now: Date): number {
  return importance(card.weight) * (retrievability(card.fsrs, now) - retrievability(card.fsrs, addDays(now, 1)));
}

/**
 * §3.5: the 5 cards with the highest current R first (easy wins),
 * then the rest by importance · (R(today) − R(tomorrow)), descending.
 */
export function orderReentry<C extends SchedCard>(cards: readonly C[], now: Date): C[] {
  const r = new Map(cards.map((c) => [c.id, retrievability(c.fsrs, now)] as const));
  const byR = cards.slice().sort((a, b) => (r.get(b.id) ?? 0) - (r.get(a.id) ?? 0));
  const warm = byR.slice(0, REENTRY_WARMUP);
  const rest = byR.slice(REENTRY_WARMUP);
  const loss = new Map(rest.map((c) => [c.id, weightedDayLoss(c, now)] as const));
  rest.sort((a, b) => (loss.get(b.id) ?? 0) - (loss.get(a.id) ?? 0));
  return [...warm, ...rest];
}
