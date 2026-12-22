import { Rating, State } from 'ts-fsrs';
import { countsAsReview } from './optimize';
import type { Card, ReviewLogEntry } from './types';

/** Forgetting counts from this gap on: before that a card is still being learned, whatever its wording. */
export const LATE_DAYS = 7;
/** Forgotten late at least this often … */
export const OFTEN = 2;
/** … and in at least this share of the late reviews, twice of what the goal of 90 % expects anyway. */
export const OFTEN_SHARE = 0.2;

type HistoryLog = Pick<ReviewLogEntry, 'cardId' | 'review' | 'rating' | 'state'>;

/**
 * Cards that keep slipping (§10), with how often: often forgotten after a real gap since the card
 * was last edited (or confirmed with „Passt so“). Repeating them further rarely helps; a clearer
 * question, a split or an own example usually does.
 */
export function slippingCards(cards: ReadonlyArray<Pick<Card, 'id' | 'fsrs' | 'suspended' | 'lapseBaseline'>>, logs: readonly HistoryLog[]): Map<string, number> {
  const byCard = new Map<string, HistoryLog[]>();
  for (const l of logs) {
    if (!countsAsReview(l)) continue;
    const list = byCard.get(l.cardId);
    if (list) list.push(l);
    else byCard.set(l.cardId, [l]);
  }
  const out = new Map<string, number>();
  for (const c of cards) {
    if (c.suspended) continue;
    const own = (byCard.get(c.id) ?? []).sort((a, b) => a.review.getTime() - b.review.getTime());
    const isLapse = (l: HistoryLog) => l.state === State.Review && l.rating === Rating.Again;
    // The baseline counts lapses; some may lie before the history begins (cards from Anki).
    const unseen = Math.max(0, c.fsrs.lapses - own.filter(isLapse).length);
    let before = Math.max(0, (c.lapseBaseline ?? 0) - unseen);
    let late = 0;
    let forgotten = 0;
    own.forEach((l, i) => {
      if (before > 0) {
        if (isLapse(l)) before--;
        return;
      }
      const gap = i > 0 ? (l.review.getTime() - own[i - 1]!.review.getTime()) / 86_400_000 : 0;
      // Rounded: a week later but a few hours earlier in the day is still a week.
      if (l.state !== State.Review || Math.round(gap) < LATE_DAYS) return;
      late++;
      if (l.rating === Rating.Again) forgotten++;
    });
    if (forgotten >= OFTEN && forgotten >= late * OFTEN_SHARE) out.set(c.id, forgotten);
  }
  return out;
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
