import type { Card, SchedCard } from './types';

/**
 * Sibling cards come from one note – gaps of the same sentence, areas of the same picture. Shown
 * back to back, one gives away the other's answer and the retrieval is worth little. So a session
 * takes one card per note first and keeps siblings apart; nothing is postponed to another day.
 */
type NoteFields = Pick<SchedCard, 'id' | 'noteId' | 'ankiKey'>;

/** Other cards between two siblings, where the queue allows it. */
export const SIBLING_GAP = 5;

export function noteKey(c: NoteFields): string {
  if (c.noteId) return c.noteId;
  if (c.ankiKey) return c.ankiKey.slice(0, c.ankiKey.lastIndexOf('#'));
  return c.id;
}

/** The first card of every note in the given order, then their siblings – so a short session has none. */
export function siblingsLast<C extends NoteFields>(ordered: readonly C[]): C[] {
  const seen = new Set<string>();
  const first: C[] = [];
  const later: C[] = [];
  for (const c of ordered) {
    const key = noteKey(c);
    (seen.has(key) ? later : first).push(c);
    seen.add(key);
  }
  return [...first, ...later];
}

/** Keep the order, but pull the next unrelated card forward while a sibling was just shown. */
export function spaceSiblings<C extends NoteFields>(queue: readonly C[], gap = SIBLING_GAP): C[] {
  const rest = queue.slice();
  const out: C[] = [];
  while (rest.length) {
    const recent = new Set(out.slice(-gap).map(noteKey));
    const i = rest.findIndex((c) => !recent.has(noteKey(c)));
    // Only siblings left: at least take the one whose note was shown longest ago.
    out.push(...rest.splice(i >= 0 ? i : oldest(rest, out), 1));
  }
  return out;
}

function oldest<C extends NoteFields>(rest: readonly C[], out: readonly C[]): number {
  const keys = out.map(noteKey);
  let best = 0;
  let bestAt = Infinity;
  rest.forEach((c, i) => {
    const at = keys.lastIndexOf(noteKey(c));
    if (at < bestAt) [best, bestAt] = [i, at];
  });
  return best;
}

/** Parts are made while checking, long after their card; gaps of one sentence are made all at once. */
const LATER_MS = 60_000;

/** Suspended cards that live on as parts made from them („Karten verbessern“): only the old version rests. */
export function splitUp(cards: readonly Pick<Card, 'id' | 'noteId' | 'ankiKey' | 'suspended' | 'createdAt'>[]): Set<string> {
  const newest = new Map<string, number>();
  for (const c of cards) {
    // Parts never come from Anki; an Anki sibling is a question of its own.
    if (c.suspended || c.ankiKey || !c.noteId) continue;
    newest.set(c.noteId, Math.max(newest.get(c.noteId) ?? 0, c.createdAt.getTime()));
  }
  return new Set(cards.filter((c) => c.suspended && (newest.get(noteKey(c)) ?? 0) > c.createdAt.getTime() + LATER_MS).map((c) => c.id));
}
