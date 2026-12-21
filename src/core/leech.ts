import type { Card } from './types';

/**
 * Cards that keep slipping (§10): after this many lapses since the card was last edited
 * (or last confirmed with „Passt so“) the card is quietly marked. Repeating it further rarely
 * helps – a clearer question, a split or an own example usually does.
 */
export const LEECH_LAPSES = 4;

type LeechFields = Pick<Card, 'fsrs' | 'suspended' | 'lapseBaseline'>;

export function lapsesSinceBaseline(c: LeechFields): number {
  return Math.max(0, c.fsrs.lapses - (c.lapseBaseline ?? 0));
}

export function isLeech(c: LeechFields): boolean {
  return !c.suspended && lapsesSinceBaseline(c) >= LEECH_LAPSES;
}

/** Content edits give the card a fresh start; layout-only edits (weight, topic, …) do not. */
export function contentChanged(
  before: Pick<Card, 'front' | 'back' | 'steps'>,
  after: Pick<Card, 'front' | 'back' | 'steps'>,
): boolean {
  return (
    before.front !== after.front || before.back !== after.back || (before.steps ?? []).join('\n') !== (after.steps ?? []).join('\n')
  );
}
