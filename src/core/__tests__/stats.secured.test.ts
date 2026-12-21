import { describe, expect, it } from 'vitest';
import { createEmptyCard } from 'ts-fsrs';
import { SECURE_STABILITY_DAYS, securedCount } from '../stats';

const NOW = new Date('2026-12-21T10:00:00');
const DAY = 86_400_000;
const c = (stability: number, state: number, suspended = false, reviewedDaysAgo = 1) => ({
  fsrs: { ...createEmptyCard(NOW), stability, state, last_review: new Date(NOW.getTime() - reviewedDaysAgo * DAY) },
  suspended,
});

describe('securedCount', () => {
  it('counts learned, active cards with long stability only', () => {
    expect(
      securedCount([
        c(SECURE_STABILITY_DAYS, 2),
        c(SECURE_STABILITY_DAYS - 1, 2),
        c(40, 2, true),
        c(0, 0),
      ], NOW),
    ).toBe(1);
  });
  it('drops cards that are no longer recalled (long pause)', () => {
    expect(securedCount([c(30, 2, false, 5)], NOW)).toBe(1);
    expect(securedCount([c(30, 2, false, 200)], NOW)).toBe(0);
  });
});
