import type { Overview } from '../core/check';

/** The last „Fehlende Karten finden“ of a deck. Only a look back, so it is not part of the backup. */
export interface StoredOverview extends Overview {
  at: number;
}
const keyOf = (deckId: string) => `engram.check.${deckId}`;

export function readOverview(deckId: string): StoredOverview | null {
  try {
    return JSON.parse(localStorage.getItem(keyOf(deckId)) ?? 'null') as StoredOverview | null;
  } catch {
    return null;
  }
}

export function saveOverview(deckId: string, o: StoredOverview): void {
  try {
    localStorage.setItem(keyOf(deckId), JSON.stringify(o));
  } catch {
    /* private mode: shown this once */
  }
}
