import type { Card } from './types';

type Sides = Pick<Card, 'deckId' | 'front' | 'back' | 'steps'>;

/** Same text, apart from spacing and capitals, in the same deck. Pictures count by their name. */
export function sameKey(c: Omit<Sides, 'deckId'>): string {
  const plain = (t: string) => t.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return JSON.stringify([plain(c.front), plain(c.back), ...(c.steps ?? []).map(plain)]);
}

/**
 * Cards that exist twice. The one with the most reviews stays (then the older one), so no progress is
 * lost; suspended cards are left alone – the original of a split card may look like one of its parts.
 */
export function surplusCards<C extends Sides & Pick<Card, 'id' | 'fsrs' | 'suspended' | 'createdAt'>>(cards: readonly C[]): C[] {
  const groups = new Map<string, C[]>();
  for (const c of cards) {
    if (c.suspended) continue;
    const key = c.deckId + sameKey(c);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.values()].flatMap((g) =>
    g.sort((a, b) => b.fsrs.reps - a.fsrs.reps || a.createdAt.getTime() - b.createdAt.getTime()).slice(1),
  );
}
