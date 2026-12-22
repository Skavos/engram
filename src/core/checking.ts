import { isNew, Rating, type Grade } from './scheduler';
import type { SchedCard } from './types';

/**
 * „Geprüfte Karten lernen“ (§10): what was accepted in „Prüfen“ collects over several batches and is
 * learned in rounds of its own, for the rest of the learning day.
 */

/** Cards per batch in „Prüfen“: it takes attention, after ten a pause does good. */
export const BATCH = 10;

/** A longer list is served in rounds of this size, oldest first – they had the most distance. */
export const CHECKED_ROUND = 20;

export interface CheckedCard {
  id: string;
  /** Reworded: keeps its schedule. Otherwise a new card. */
  revised: boolean;
  /** First answer after checking. */
  answer?: 'known' | 'missed';
}

/** Accepted today and not answered since; suspended or deleted cards drop out. */
export function openChecked<C extends Pick<SchedCard, 'id' | 'suspended'>>(cards: readonly C[], checked: readonly CheckedCard[]): C[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return checked.filter((x) => !x.answer).flatMap((x) => byId.get(x.id) ?? []).filter((c) => !c.suspended);
}

/**
 * Cards that rest today in every other round: their new wording still waits to be checked (`waiting`),
 * or its answer was just read. A missed one is back at once – that answer counted.
 */
export function restingIds(waiting: readonly string[], checked: readonly CheckedCard[]): Set<string> {
  return new Set([...waiting, ...checked.filter((x) => x.revised && x.answer !== 'missed').map((x) => x.id)]);
}

/**
 * Minutes after reading the answer, „Gewusst“ says nothing about the weeks since the last review:
 * it must not lengthen the interval. „Noch nicht“ does say something, and a new card has to start somewhere.
 */
export function isPractice(card: Pick<SchedCard, 'id' | 'fsrs'>, grade: Grade, checked: readonly CheckedCard[]): boolean {
  if (grade === Rating.Again || isNew(card.fsrs)) return false;
  return checked.some((x) => x.id === card.id && x.revised && !x.answer);
}

export function withAnswer(checked: readonly CheckedCard[], id: string, grade: Grade): CheckedCard[] {
  return checked.map((x) => (x.id === id && !x.answer ? { ...x, answer: grade === Rating.Again ? 'missed' : 'known' } : x));
}
