import { describe, expect, it } from 'vitest';
import { Rating, type Grade } from 'ts-fsrs';
import { rate, retrievability, scheduler, newFsrsCard, REQUEST_RETENTION } from '../scheduler';
import { addDays } from '../time';
import { reviewCard, T0 } from './helpers';

describe('Retrievability (ts-fsrs)', () => {
  it('is 0.90 at t = S (card with integer stability, via get_retrievability)', () => {
    for (const s of [1, 3, 10, 42, 365]) {
      const c = reviewCard('x', { stability: s, ago: s });
      expect(Math.abs(retrievability(c.fsrs, T0) - 0.9)).toBeLessThan(1e-6);
    }
  });

  it('is 0.90 at t = S for a card produced by real ts-fsrs reviews', () => {
    let card = newFsrsCard(T0);
    let now = T0;
    for (const grade of [Rating.Good, Rating.Good, Rating.Good, Rating.Hard, Rating.Good] as Grade[]) {
      card = rate(card, grade, now).card;
      now = card.due;
    }
    const s = card.stability;
    expect(s).toBeGreaterThan(1);
    expect(Math.abs(scheduler.forgetting_curve(s, s) - 0.9)).toBeLessThan(1e-6);
  });

  it('uses request_retention 0.9 and decreases over time', () => {
    expect(scheduler.parameters.request_retention).toBe(REQUEST_RETENTION);
    const c = reviewCard('x', { stability: 10, ago: 0 });
    const r5 = retrievability(c.fsrs, addDays(T0, 5));
    const r20 = retrievability(c.fsrs, addDays(T0, 20));
    expect(r5).toBeGreaterThan(0.9);
    expect(r20).toBeLessThan(0.9);
  });

  it('is 0 for new cards', () => {
    expect(retrievability(newFsrsCard(T0), T0)).toBe(0);
  });
});
