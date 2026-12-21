import type { SessionKind } from '../core/session';

export interface SessionSummary {
  deckId: string;
  deckName: string;
  kind: SessionKind;
  answered: number;
  minutes: number;
  metricLabel: string;
  before: number | null;
  after: number | null;
}

let last: SessionSummary | null = null;

export function setLastSummary(s: SessionSummary): void {
  last = s;
}

export function getLastSummary(): SessionSummary | null {
  return last;
}
