import { describe, expect, it } from 'vitest';
import { cardsPerMinute, clampDailyMinutes, dailyGoal, DEFAULT_CARDS_PER_MINUTE, estimateMinutes } from '../goal';
import { weekRhythm } from '../stats';
import { addDays, dayKey } from '../time';
import { T0 } from './helpers';

describe('Tagesziel (§3.4)', () => {
  it('starts with ≈ 8 cards per minute and learns from real answer times', () => {
    expect(cardsPerMinute([])).toBe(DEFAULT_CARDS_PER_MINUTE);
    expect(cardsPerMinute(Array(40).fill(12_000))).toBeCloseTo(5, 5);
    // breaks (> 5 min) do not count
    expect(cardsPerMinute([...Array(40).fill(10_000), 3_600_000])).toBeCloseTo(6, 5);
  });

  it('derives the goal from dailyMinutes (10–60)', () => {
    expect(clampDailyMinutes(5)).toBe(10);
    expect(clampDailyMinutes(90)).toBe(60);
    expect(dailyGoal(10, 8)).toBe(80);
    expect(estimateMinutes(80, 8)).toBe(10);
    expect(estimateMinutes(1, 8)).toBe(1);
  });
});

describe('Wochenrhythmus', () => {
  it('counts active days of the last 7, without streak logic', () => {
    const active = new Set([0, 1, 3, 6, 9].map((d) => dayKey(addDays(T0, -d))));
    const r = weekRhythm(active, T0);
    expect(r.count).toBe(4);
    expect(r.days).toEqual([true, false, false, true, false, true, true]);
  });
});
