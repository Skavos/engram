import { describe, expect, it } from 'vitest';
import { cardsPerMinute, clampDailyMinutes, dailyGoal, DEFAULT_CARDS_PER_MINUTE, estimateMinutes, newCardsPerDay } from '../goal';
import { weekDecks, weekRhythm } from '../stats';
import { addDays, dayKey } from '../time';
import { T0 } from './helpers';

describe('Tagesziel (§3.4)', () => {
  it('starts with ≈ 8 cards per minute and learns from real answer times', () => {
    expect(cardsPerMinute([])).toBe(DEFAULT_CARDS_PER_MINUTE);
    expect(cardsPerMinute(Array(40).fill(12_000))).toBeCloseTo(5, 5);
    // breaks (> 5 min) do not count
    expect(cardsPerMinute([...Array(40).fill(10_000), 3_600_000])).toBeCloseTo(6, 5);
  });

  it('without an exam as many new cards a day as in Anki, fewer on short days', () => {
    expect(newCardsPerDay(dailyGoal(45, 8))).toBe(20);
    expect(newCardsPerDay(dailyGoal(10, 4))).toBe(8);
    expect(newCardsPerDay(10)).toBe(5);
  });
  it('derives the goal from maxMinutes (10–60)', () => {
    expect(clampDailyMinutes(5)).toBe(10);
    expect(clampDailyMinutes(90)).toBe(60);
    expect(dailyGoal(10, 8)).toBe(80);
    expect(estimateMinutes(80, 8)).toBe(10);
    expect(estimateMinutes(1, 8)).toBe(1);
  });
});

describe('Wochenrhythmus', () => {
  it('counts active days of the calendar week (Mon–Sun), without streak logic', () => {
    const thursday = addDays(T0, 3); // T0 is a Monday
    const active = new Set([0, 1, 3, 4, 6, 9].map((d) => dayKey(addDays(thursday, -d))));
    const r = weekRhythm(active, thursday);
    // Thu, Wed, Mon of this week; Sun/Fri/Mon of last week do not count
    expect(r.count).toBe(3);
    expect(r.days).toEqual([true, false, true, true, false, false, false]);
    expect(r.future).toEqual([false, false, false, false, true, true, true]);
  });

  it('starts fresh every Monday (fresh-start effect)', () => {
    const lastWeek = new Set([1, 2, 3].map((d) => dayKey(addDays(T0, -d))));
    const r = weekRhythm(lastWeek, T0);
    expect(r.count).toBe(0);
    expect(r.future.filter(Boolean)).toHaveLength(6);
  });
});

it('knows which decks were learned on which day, a day ends at 4:00', () => {
  const at = (day: number, h: number) => new Date(2027, 0, day, h); // 4 Jan 2027 is a Monday
  const logs = [
    { deckId: 'a', review: at(4, 3) }, // still Sunday
    { deckId: 'a', review: at(4, 20) },
    { deckId: 'b', review: at(5, 1) }, // Monday night
    { deckId: 'b', review: at(6, 9) },
    { deckId: 'b', review: at(6, 10) },
  ];
  expect(weekDecks(logs, at(7, 12)).map((d) => [...d].join())).toEqual(['a,b', '', 'b', '', '', '', '']);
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
    // Tuesday 02:00 still belongs to Monday's learning day
    const r = weekRhythm(new Set([learningDayKey(lateNight)]), new Date(2027, 0, 5, 2, 0));
    expect(r.days[0]).toBe(true);
    expect(r.future[1]).toBe(true);
  });
});

import { activeTime, blockBudget, cardsForBudget, CARD_TIME_CAP_MS, goalTimeLeft, shareMinutes, SPRINT_MINUTES } from '../goal';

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
  it('splits the minutes of a day over its decks, and they add up', () => {
    expect(shareMinutes(8, [30, 10, 9])).toEqual([5, 2, 1]);
    expect(shareMinutes(5, [1, 1, 1])).toEqual([2, 2, 1]);
    expect(shareMinutes(0, [0, 0])).toEqual([0, 0]);
    for (const [m, counts] of [[15, [7, 7, 7, 7]], [1, [3, 9]], [17, [1, 100, 5]]] as const)
      expect(shareMinutes(m, counts).reduce((a, b) => a + b, 0)).toBe(m);
  });
  it('keeps enough cards at hand to fill the time', () => {
    expect(cardsForBudget(5 * 60_000, 8)).toBe(60);
    expect(cardsForBudget(60_000, 2)).toBe(10);
  });
});
