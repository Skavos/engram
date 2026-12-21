import type { Curve } from '../core/curves';
import type { Tone } from '../core/tones';
import type { SessionKind } from '../core/session';

export interface SessionSummary {
  deckId: string;
  deckName: string;
  kind: SessionKind;
  answered: number;
  minutes: number;
  /** First session after a pause of ≥ 3 days (re-entry). */
  returned: boolean;
  metricLabel: string;
  before: number | null;
  after: number | null;
  /** Cards missed in this session that keep slipping (core/leech). */
  leechIds: string[];
  tone: Tone;
  /** Forgetting curves of the cards practised in this session, before and after. */
  curvesBefore: Curve[];
  curvesAfter: Curve[];
  curveEnd: string;
}

let last: SessionSummary | null = null;
/** Cards just accepted in „Prüfen“, for a „fresh“ session right after. */
let fresh: string[] = [];

export function setFreshCards(ids: string[]): void {
  fresh = ids.slice();
}

export function getFreshCards(): string[] {
  return fresh;
}

export function setLastSummary(s: SessionSummary): void {
  last = s;
}

export function getLastSummary(): SessionSummary | null {
  return last;
}
