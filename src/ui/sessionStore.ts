import type { Curve } from '../core/curves';
import type { Tone } from '../core/tones';
import type { SessionKind } from '../core/session';

export interface SessionSummary {
  deckId: string;
  deckName: string;
  kind: SessionKind;
  /** Only this topic was gone through. */
  topic?: string;
  answered: number;
  /** Known answers that did not count for the schedule (core/checking). */
  practised: number;
  minutes: number;
  /** First session after a pause of ≥ 3 days (re-entry). */
  returned: boolean;
  metricLabel: string;
  metricNote?: string;
  before: number | null;
  after: number | null;
  /** Cards missed in this session; the ones that keep slipping are named at the end. */
  missedIds: string[];
  tone: Tone;
  /** Forgetting curves of the cards practised in this session, before and after. */
  curvesBefore: Curve[];
  curvesAfter: Curve[];
  curveEnd: string;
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
