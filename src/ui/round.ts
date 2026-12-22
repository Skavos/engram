import { learningDayStart } from '../core/time';

/**
 * „Alle durchgehen“: when the round through a deck began. A round lasts at most for the learning day,
 * and which cards are still missing follows from their last review – so it can be left and picked up
 * again at any time, also after Android dropped the app.
 */
const keyOf = (deckId: string) => `engram.round.${deckId}`;

export function roundStart(deckId: string, now: Date): Date | undefined {
  try {
    const at = Number(localStorage.getItem(keyOf(deckId)));
    return at >= learningDayStart(now).getTime() && at <= now.getTime() ? new Date(at) : undefined;
  } catch {
    return undefined;
  }
}

export function beginRound(deckId: string, now: Date): void {
  try {
    localStorage.setItem(keyOf(deckId), String(now.getTime()));
  } catch {
    /* private mode: the round just cannot be resumed */
  }
}
