import { DAILY_CARDS_MAX } from './goal';

/**
 * Whether more cards a day would help: the smallest limit that comes close to what the largest would
 * reach. Above that every card brings next to nothing. Little tolerance, because whoever forgets faster
 * than FSRS expects needs more than it says: docs/UX-PRUEFUNG.md.
 */
export const ENOUGH = 0.01;

/** The limits that are compared, all of them on the slider. */
export const ADVICE_STEPS = [20, 40, 60, 80, 100, 120, 150, 200, 250, DAILY_CARDS_MAX];

/** `recall`: expected recall on the exam day if at most so many cards a day are learned. */
export function neededCards(recall: (cards: number) => number): number {
  const target = recall(DAILY_CARDS_MAX) - ENOUGH;
  return ADVICE_STEPS.find((n) => recall(n) >= target) ?? DAILY_CARDS_MAX;
}
