import { isNew } from './scheduler';
import type { SchedCard } from './types';

/**
 * Pretesting (Richland, Kornell & Kao 2009): trying to answer *before* learning – even wrongly –
 * makes the later lesson stick better. Engram lets you guess new cards of a topic once, e.g.
 * before the lecture. Nothing is rated: the cards stay new for FSRS.
 */
export const PRETEST_SIZE = 10;

type PretestCard = Pick<SchedCard, 'fsrs' | 'suspended' | 'topic' | 'weight' | 'createdAt'>;

const isCandidate = (c: PretestCard) => !c.suspended && isNew(c.fsrs);

/** Topics among the not yet learned cards, in order of first appearance; `null` = without topic. */
export function newTopics(cards: readonly PretestCard[]): Array<{ topic: string | null; count: number }> {
  const counts = new Map<string | null, number>();
  const sorted = cards.filter(isCandidate).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const c of sorted) {
    const t = c.topic?.trim() || null;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts].map(([topic, count]) => ({ topic, count }));
}

/** Up to 10 new cards (of one topic, if given): most important first, then in import order. */
export function pretestQueue<C extends PretestCard>(cards: readonly C[], topic?: string | null): C[] {
  return cards
    .filter(isCandidate)
    .filter((c) => topic === undefined || (c.topic?.trim() || null) === topic)
    .sort((a, b) => b.weight - a.weight || a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, PRETEST_SIZE);
}
