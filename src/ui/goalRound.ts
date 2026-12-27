import { carryOn, isFinished, roundProgress, wrapUp, type SessionState } from '../core/session';
import type { Card, Deck } from '../core/types';
import { goalBudget, goalQueue, loadDayContext, moreRoundTime } from './plan';

/** What a round needs to know about its time (the rest of it: screens/Sprint). */
export interface RoundTime {
  deck: Deck;
  cards: Map<string, Card>;
  session: SessionState;
  cpm: number;
  /** A round of the daily goal ends by real minutes, any other by its cards. */
  budgetMs: number | null;
  /** Learning time so far (visible time per card, capped). */
  activeMs: number;
  /** From this learning time on the rest of the round is planned afresh (daily goal only). */
  replanMs: number;
  /** The queue holds all cards of the round, not only those for the next minutes. */
  whole: boolean;
  /** „Alle durchgehen“: cards of the round done before a break. */
  earlier: number;
  /** 0–1, never steps back. */
  progress: number;
  reentry: boolean;
}

/** Time still to come: that of the cards, or what is left of the minutes if the cards last longer. */
export function restMs(s: RoundTime): number {
  const cardsMs = ((s.session.queue.length - s.session.position) * 60_000) / s.cpm;
  const timeMs = s.budgetMs === null ? 0 : s.budgetMs - s.activeMs;
  // Time already up: only missed cards are left.
  return timeMs <= 0 ? cardsMs : s.whole ? Math.min(timeMs, cardsMs) : timeMs;
}

/** Moves only with an answer, never by itself: a running clock would push. */
export function withProgress<T extends RoundTime>(s: T): T {
  const at = s.budgetMs === null ? roundProgress(s.session, s.earlier) : isFinished(s.session) ? 1 : s.activeMs / Math.max(1, s.activeMs + restMs(s));
  return { ...s, progress: Math.max(s.progress, at) };
}

/**
 * After every answer. A round of the daily goal runs through until today's plan is done for this deck,
 * like Anki: no stop in between. Every five minutes the rest is planned afresh, because the answers so
 * far decide what helps most next. At the end only the missed cards still come back, until each was
 * known once. The first round after a pause stays short.
 */
export async function goalOn<T extends RoundTime>(s: T, now?: Date): Promise<T> {
  if (s.budgetMs === null) return s;
  const up = s.activeMs >= s.budgetMs;
  if (!up && s.activeMs < s.replanMs && !isFinished(s.session)) return s;
  // The answer is saved by now: if the plan cannot be read, the round goes on with the cards it has.
  const ctx = s.reentry ? null : await loadDayContext(now).catch((e: unknown) => console.error(e));
  if (!ctx) return up ? { ...s, session: wrapUp(s.session) } : s;
  const budgetMs = up ? s.activeMs + moreRoundTime(ctx, s.deck) : s.budgetMs;
  if (budgetMs <= s.activeMs) return { ...s, session: wrapUp(s.session) };
  const { cards, whole } = goalQueue(ctx, s.deck);
  for (const c of cards) s.cards.set(c.id, c);
  return { ...s, budgetMs, replanMs: s.activeMs + goalBudget(ctx), whole, session: carryOn(s.session, cards.map((c) => c.id)) };
}
