import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { createRng } from '../rng';
import { addDays, addMs } from '../time';
import { rate, retrievability } from '../scheduler';
import { buildDayQueue, eligibleCards } from '../queue';
import { isReentry, orderReentry, REENTRY_WARMUP, weightedDayLoss } from '../reentry';
import type { SchedCard, Weight } from '../types';
import { newCard, T0 } from './helpers';

/** 150 cards learned over 3 weeks with random outcomes, then a 10-day pause. */
function deckAfterPause(seed: number): { cards: SchedCard[]; lastActive: Date; now: Date } {
  const rng = createRng(seed);
  const cards: SchedCard[] = Array.from({ length: 150 }, (_, i) =>
    newCard(`c${i}`, { weight: ((i % 3) + 1) as Weight, createdAt: addMs(T0, i) }),
  );
  let lastActive = T0;
  for (let d = 0; d < 21; d++) {
    const day = addDays(T0, d);
    eligibleCards(cards, day)
      .slice(0, 25)
      .forEach((c, k) => {
        const t = addMs(day, k * 10_000);
        const p = c.fsrs.state === 0 ? 0.7 : retrievability(c.fsrs, t);
        const u = rng();
        const grade = u < p ? (u < p * 0.2 ? Rating.Easy : Rating.Good) : Rating.Again;
        c.fsrs = rate(c.fsrs, grade, t).card;
        lastActive = t;
      });
  }
  return { cards, lastActive, now: addDays(lastActive, 10) };
}

describe('Re-Entry (§3.5)', () => {
  it('detects a pause of ≥ 3 days', () => {
    expect(isReentry(T0, addDays(T0, 2))).toBe(false);
    expect(isReentry(T0, addDays(T0, 3))).toBe(true);
    expect(isReentry(undefined, T0)).toBe(false);
  });

  it('after a 10-day pause: 5 highest-R cards first, then by weighted 24-h loss', () => {
    const { cards, lastActive, now } = deckAfterPause(11);
    expect(isReentry(lastActive, now)).toBe(true);
    const due = eligibleCards(cards, now);
    expect(due.length).toBeGreaterThan(REENTRY_WARMUP + 5);

    const order = orderReentry(due, now);
    const r = (c: SchedCard) => retrievability(c.fsrs, now);
    const head = order.slice(0, REENTRY_WARMUP);
    const tail = order.slice(REENTRY_WARMUP);
    const minHead = Math.min(...head.map(r));
    for (const c of tail) expect(r(c)).toBeLessThanOrEqual(minHead);
    for (let i = 1; i < head.length; i++) expect(r(head[i - 1]!)).toBeGreaterThanOrEqual(r(head[i]!));
    for (let i = 1; i < tail.length; i++) {
      expect(weightedDayLoss(tail[i - 1]!, now)).toBeGreaterThanOrEqual(weightedDayLoss(tail[i]!, now));
    }
  });

  it('the day queue in re-entry mode keeps that order (no new cards)', () => {
    const { cards, now } = deckAfterPause(5);
    const learned = cards.filter((c) => c.fsrs.state !== 0);
    const { cards: queue, mode } = buildDayQueue({
      cards: learned,
      now,
      exam: null,
      reentry: true,
      limit: 1000,
      newAllowed: 0,
      dailyTarget: 80,
    });
    expect(mode).toBe('reentry');
    expect(queue.map((c) => c.id)).toEqual(orderReentry(eligibleCards(learned, now), now).map((c) => c.id));
  });
});
