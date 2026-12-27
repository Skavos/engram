import { BLOCK_CARDS } from '../core/goal';
import { carryOn, isFinished, wrapUp, type SessionState } from '../core/session';
import type { Card, Deck } from '../core/types';
import { goalQueue, loadDayContext, moreRoundCards } from './plan';
import { logError } from './usage';

/** What a round needs to know about its length (the rest of it: screens/Sprint). */
export interface RoundPlan {
  deck: Deck;
  cards: Map<string, Card>;
  session: SessionState;
  /** How many cards a round of the day has. Null: any other round, which is what its queue holds. */
  planned: number | null;
  /** From so many cards on the rest of the round is planned afresh. */
  replanAt: number;
  /** „Alle durchgehen“: cards of the round done before a break. */
  earlier: number;
  /** 0–1, never steps back. */
  progress: number;
  reentry: boolean;
}

const seenIn = (s: SessionState) => new Set(s.answers.map((a) => a.cardId));

/** Cards still to come: those not seen yet, and the missed ones that come back. */
function ahead(s: RoundPlan): { fresh: number; again: number } {
  const queue = [...new Set(s.session.queue.slice(s.session.position))];
  const seen = seenIn(s.session);
  const again = queue.filter((id) => seen.has(id)).length;
  return { again, fresh: Math.max(queue.length - again, s.planned === null ? 0 : s.planned - seen.size) };
}

/** The number on „Weiter“: like everywhere, a card that comes back does not count again. */
export function restCards(s: RoundPlan): number {
  const { fresh, again } = ahead(s);
  return fresh || again;
}

/** Moves with every answer, and with nothing else. */
export function withProgress<T extends RoundPlan>(s: T): T {
  const done = s.earlier + s.session.position;
  const { fresh, again } = ahead(s);
  const at = isFinished(s.session) ? 1 : done / Math.max(1, done + fresh + again);
  return { ...s, progress: Math.max(s.progress, at) };
}

/**
 * After every answer. A round of the day runs through until today's plan is done for this deck, like
 * Anki: no stop in between, every card once. After every block the rest is planned afresh, because the
 * answers so far decide what helps most next. At the end only the missed cards still come back, until
 * each was known once. How long it takes plays no part. The first round after a pause stays short.
 */
export async function goalOn<T extends RoundPlan>(s: T, now?: Date): Promise<T> {
  if (s.planned === null) return s;
  const seen = seenIn(s.session);
  const through = seen.size >= s.planned;
  if (!through && seen.size < s.replanAt && !isFinished(s.session)) return s;
  // The answer is saved by now: if the plan cannot be read, the round goes on with the cards it has.
  const ctx = s.reentry ? null : await loadDayContext(now).catch(logError);
  if (!ctx) return through ? { ...s, session: wrapUp(s.session) } : s;
  const want = Math.min(BLOCK_CARDS, (through ? moreRoundCards(ctx, s.deck) : s.planned - seen.size));
  // Missed cards come back by themselves (core/session). A few more, as some of these may be among them.
  const next = goalQueue(ctx, s.deck, BLOCK_CARDS + seen.size)
    .cards.filter((c) => !seen.has(c.id))
    .slice(0, want);
  if (next.length === 0) return { ...s, session: wrapUp(s.session) };
  for (const c of next) s.cards.set(c.id, c);
  // Fewer than wanted: the deck holds no more.
  const planned = next.length < want ? seen.size + next.length : through ? seen.size + moreRoundCards(ctx, s.deck) : s.planned;
  return { ...s, planned, replanAt: seen.size + BLOCK_CARDS, session: carryOn(s.session, next.map((c) => c.id)) };
}
