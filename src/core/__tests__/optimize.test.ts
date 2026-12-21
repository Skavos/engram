import { describe, expect, it } from 'vitest';
import {
  OPTIMIZE_EVERY_DAYS,
  OPTIMIZE_MIN_NEW_REVIEWS,
  OPTIMIZE_MIN_REVIEWS,
  optimizeDue,
  shouldAdopt,
  toRevlogCsv,
} from '../optimize';
import { DAY_MS } from '../time';

const now = new Date('2026-12-21T10:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * DAY_MS);

describe('optimizeDue', () => {
  it('waits for enough own reviews', () => {
    expect(optimizeDue(OPTIMIZE_MIN_REVIEWS - 10, {}, now)).toEqual({ due: false, reason: 'too-few', missing: 10 });
  });
  it('fits the first time once enough reviews exist', () => {
    expect(optimizeDue(OPTIMIZE_MIN_REVIEWS, {}, now)).toEqual({ due: true });
  });
  it('does not retry within a day after an attempt', () => {
    expect(optimizeDue(5000, { fsrsOptimizeTriedAt: ago(0.5) }, now)).toEqual({ due: false, reason: 'retry-later' });
    expect(optimizeDue(5000, { fsrsOptimizeTriedAt: ago(1.5) }, now)).toEqual({ due: true });
  });
  it('re-fits at most monthly', () => {
    const s = { fsrsOptimizedAt: ago(OPTIMIZE_EVERY_DAYS - 1), fsrsOptimizedReviews: 1000 };
    expect(optimizeDue(3000, s, now)).toEqual({ due: false, reason: 'recent' });
  });
  it('re-fits only with enough new reviews', () => {
    const s = { fsrsOptimizedAt: ago(OPTIMIZE_EVERY_DAYS + 1), fsrsOptimizedReviews: 1500 };
    expect(optimizeDue(1500 + OPTIMIZE_MIN_NEW_REVIEWS - 1, s, now)).toEqual({ due: false, reason: 'few-new' });
    expect(optimizeDue(1500 + OPTIMIZE_MIN_NEW_REVIEWS, s, now)).toEqual({ due: true });
  });
});

describe('toRevlogCsv', () => {
  const log = (cardId: string, iso: string, rating: number, state: number, durationMs?: number) => ({
    cardId,
    review: new Date(iso),
    rating,
    state,
    durationMs,
  });

  it('writes the optimiser header and rows sorted by time', () => {
    const csv = toRevlogCsv([
      log('b', '2026-12-02T08:00:00Z', 3, 2, 4200.4),
      log('a', '2026-12-01T08:00:00Z', 1, 0),
    ]);
    expect(csv.split('\n')).toEqual([
      'card_id,review_time,review_rating,review_state,review_duration',
      `a,${Date.parse('2026-12-01T08:00:00Z')},1,0,0`,
      `b,${Date.parse('2026-12-02T08:00:00Z')},3,2,4200`,
    ]);
  });
  it('drops unrated (manual) entries', () => {
    const csv = toRevlogCsv([log('a', '2026-12-01T08:00:00Z', 0, 0), log('a', '2026-12-02T08:00:00Z', 4, 1)]);
    expect(csv.split('\n')).toHaveLength(2);
  });
  it('quotes unusual ids', () => {
    const csv = toRevlogCsv([log('x,"y"', '2026-12-01T08:00:00Z', 3, 0)]);
    expect(csv.split('\n')[1]?.startsWith('"x,""y"""')).toBe(true);
  });
});

describe('shouldAdopt', () => {
  it('adopts only a strictly better fit', () => {
    expect(shouldAdopt({ logLoss: 0.35 }, { logLoss: 0.33 })).toBe(true);
    expect(shouldAdopt({ logLoss: 0.33 }, { logLoss: 0.33 })).toBe(false);
    expect(shouldAdopt({ logLoss: 0.33 }, { logLoss: 0.36 })).toBe(false);
    expect(shouldAdopt({ logLoss: 0.33 }, { logLoss: Number.NaN })).toBe(false);
  });
});
