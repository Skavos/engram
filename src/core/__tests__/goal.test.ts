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

describe('Tagwechsel um 4 Uhr', () => {
  it('counts a session after midnight to the evening before', async () => {
    const { learningDayKey, learningDaysBetween, DAY_START_HOUR } = await import('../time');
    expect(DAY_START_HOUR).toBe(4);
    const evening = new Date(2027, 0, 4, 22, 0);
    const lateNight = new Date(2027, 0, 5, 1, 30);
    const morning = new Date(2027, 0, 5, 4, 0);
    expect(learningDayKey(lateNight)).toBe(learningDayKey(evening));
    expect(learningDayKey(morning)).not.toBe(learningDayKey(evening));
    expect(learningDaysBetween(evening, lateNight)).toBe(0);
    expect(learningDaysBetween(evening, morning)).toBe(1);
    const r = weekRhythm(new Set([learningDayKey(lateNight)]), new Date(2027, 0, 5, 2, 0));
    expect(r.days.at(-1)).toBe(true);
  });
});

import { activeTime, blockBudget, cardsForBudget, CARD_TIME_CAP_MS, goalTimeLeft, SPRINT_MINUTES } from '../goal';

describe('Lernzeit (echte Minuten)', () => {
  it('counts visible answer time, capped per card', () => {
    expect(activeTime([10_000, 20_000], 8)).toBe(30_000);
    expect(activeTime([10 * 60_000], 8)).toBe(CARD_TIME_CAP_MS);
    // missing durations (old logs) are estimated from the pace
    expect(activeTime([undefined], 6)).toBe(10_000);
  });
  it('reaches the goal by time, with a little slack', () => {
    expect(goalTimeLeft(15, 14 * 60_000)).toBe(60_000);
    expect(goalTimeLeft(15, 15 * 60_000 - 10_000)).toBe(0);
  });
  it('serves the goal in ≈ 5-minute blocks; the last one is what is left', () => {
    expect(blockBudget(12 * 60_000)).toBe(SPRINT_MINUTES * 60_000);
    expect(blockBudget(2 * 60_000)).toBe(2 * 60_000);
    expect(blockBudget(40_000)).toBe(60_000);
  });
  it('keeps enough cards at hand to fill the time', () => {
    expect(cardsForBudget(5 * 60_000, 8)).toBe(60);
    expect(cardsForBudget(60_000, 2)).toBe(10);
  });
});
