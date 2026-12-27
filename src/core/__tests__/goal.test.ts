import { describe, expect, it } from 'vitest';
import { activeTime, BREAK_MS, CARD_TIME_CAP_MS, cardsDone, cardsPerMinute, clampDailyCards, dailyLimit, DEFAULT_CARDS_PER_MINUTE, DEFAULT_MAX_CARDS, estimateMinutes, newCardsPerDay } from '../goal';
import { weekDecks, weekRhythm } from '../stats';
import { addDays, dayKey } from '../time';
import { T0 } from './helpers';

describe('Tagesgrenze in Karten (§3.4)', () => {
  const answer = (cardId: string, sessionId = 's', durationMs?: number) => ({ cardId, sessionId, durationMs, review: T0 });

  it('counts a card once per round, however often it came back or how long it lay open', () => {
    expect(cardsDone([answer('a'), answer('b'), answer('a'), answer('a', 's', 3_600_000)])).toBe(2);
    // Right before an exam cards come again on the same day: that is another card of the day.
    expect(cardsDone([answer('a', '1'), answer('a', '2')])).toBe(2);
  });

  it('without an exam as many new cards a day as in Anki, fewer on short days', () => {
    expect(newCardsPerDay(DEFAULT_MAX_CARDS)).toBe(20);
    expect(newCardsPerDay(50)).toBe(10);
    expect(newCardsPerDay(20)).toBe(5);
  });

  it('a limit set in minutes before is carried over in proportion', () => {
    expect(dailyLimit({})).toBe(DEFAULT_MAX_CARDS);
    expect(dailyLimit({ maxMinutes: 45 })).toBe(DEFAULT_MAX_CARDS);
    expect(dailyLimit({ maxMinutes: 30 })).toBe(130);
    expect(dailyLimit({ maxMinutes: 10 })).toBe(40);
    expect(dailyLimit({ maxMinutes: 30, maxCards: 240 })).toBe(240);
    expect(clampDailyCards(5)).toBe(20);
    expect(clampDailyCards(900)).toBe(300);
  });
});

describe('Lernzeit, nur für die Auswertung', () => {
  const pace = (ms: number, n = 40, times = 1) => Array.from({ length: n * times }, (_, i) => ({ cardId: `${i % n}`, sessionId: 's', durationMs: ms, review: T0 }));

  it('learns the pace from real answer times, repeats in the round included', () => {
    expect(cardsPerMinute([])).toBe(DEFAULT_CARDS_PER_MINUTE);
    expect(cardsPerMinute(pace(12_000))).toBeCloseTo(5, 5);
    expect(cardsPerMinute(pace(12_000, 40, 2))).toBeCloseTo(2.5, 5);
    // All answers from Anki share one session: the same card on another day is another card.
    expect(cardsPerMinute([...pace(12_000), ...pace(12_000).map((l) => ({ ...l, review: addDays(T0, 1) }))])).toBeCloseTo(5, 5);
    // Real breaks say nothing about the pace.
    expect(cardsPerMinute([...pace(10_000), { cardId: 'x', sessionId: 's', durationMs: BREAK_MS + 1, review: T0 }])).toBeCloseTo(6, 5);
    expect(estimateMinutes(80, 8)).toBe(10);
    expect(estimateMinutes(1, 8)).toBe(1);
  });
  it('counts visible answer time, capped per card', () => {
    expect(activeTime([10_000, 20_000], 8)).toBe(30_000);
    expect(activeTime([10 * 60_000], 8)).toBe(CARD_TIME_CAP_MS);
    // missing durations (old logs) are estimated from the pace
    expect(activeTime([undefined], 6)).toBe(10_000);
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
