import type { Tone } from '../core/tones';
import type { SessionKind } from '../core/session';
import type { DeckDay } from './plan';

export interface SessionSummary {
  deckId: string;
  deckName: string;
  kind: SessionKind;
  /** Only this topic was gone through. */
  topic?: string;
  answered: number;
  minutes: number;
  /** Ended by the learner before all cards or the time were through. */
  early?: boolean;
  /** First session after a pause of ≥ 3 days (re-entry). */
  returned: boolean;
  tone: Tone;
  /** What the day did for this deck; left out while today's plan still holds something for it. */
  day?: DeckDay;
}

const KEY = 'engram.summary';
let last: SessionSummary | null = null;

export function setLastSummary(s: SessionSummary): void {
  last = s;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* only needed after a reload */
  }
}

export function getLastSummary(): SessionSummary | null {
  if (last) return last;
  try {
    last = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as SessionSummary | null;
  } catch {
    last = null;
  }
  return last;
}
