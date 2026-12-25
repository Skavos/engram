import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { addDays, addMs, calendarDaysBetween } from '../time';
import { rate, retrievability, scheduler } from '../scheduler';
import { buildDayQueue, buildExtraRound } from '../queue';
import { examTarget, FINAL_DAYS_SAFE_R, isFinalSprint, orderFinalSprint } from '../priority';
import { forecastExamRecall } from '../forecast';
import type { SchedCard, Weight } from '../types';
import { newCard, reviewCard, T0 } from './helpers';

describe('Retrievability mit echter Zeit', () => {
  it('matches get_retrievability on whole days and is finer below a day', () => {
    const c = reviewCard('x', { stability: 4, ago: 0 });
    for (const d of [1, 2, 4, 9]) {
      const at = addDays(T0, d);
      expect(retrievability(c.fsrs, at)).toBeCloseTo(scheduler.get_retrievability(c.fsrs, at, false), 8);
    }
    const halfDay = addMs(T0, 12 * 3600_000);
    expect(scheduler.get_retrievability(c.fsrs, halfDay, false)).toBe(1); // floored
    expect(retrievability(c.fsrs, halfDay)).toBeLessThan(1);
  });
});

describe('Klausurtag', () => {
  it('keeps the exam active for the rest of the exam day', () => {
    const morning = new Date(2027, 0, 5, 7, 0);
    const noon = new Date(2027, 0, 5, 12, 0);
    expect(examTarget('2027-01-05', morning)?.getHours()).toBe(8);
    expect(examTarget('2027-01-05', noon)!.getTime()).toBe(noon.getTime() + 3600_000);
    expect(examTarget('2027-01-04', noon)).toBeNull();
    expect(examTarget(undefined, noon)).toBeNull();
  });
});

describe('Endspurt (Klausur in ≤ 2 Tagen)', () => {
  const evening = new Date(2027, 0, 4, 17, 0);
  const exam = new Date(2027, 0, 5, 8, 0);

  it('is only active in the last 2 days', () => {
    expect(isFinalSprint(evening, exam)).toBe(true);
    expect(isFinalSprint(addDays(exam, -3), exam)).toBe(false);
    expect(calendarDaysBetween(evening, exam)).toBe(1);
  });

  it('brings shaky cards back the same day – also ones answered today – and skips safe ones', () => {
    const cards: SchedCard[] = Array.from({ length: 12 }, (_, i) =>
      newCard(`n${i}`, { weight: ((i % 3) + 1) as Weight, createdAt: addMs(T0, i) }),
    );
    // first pass this afternoon: alternate Again / Hard / Good
    const afternoon = new Date(2027, 0, 4, 14, 0);
    const grades = [Rating.Again, Rating.Hard, Rating.Good] as const;
    cards.forEach((c, k) => {
      c.fsrs = rate(c.fsrs, grades[k % 3]!, addMs(afternoon, k * 10_000)).card;
    });
    const doneToday = new Set(cards.filter((_, k) => k % 3 !== 0).map((c) => c.id));

    const order = orderFinalSprint(cards, evening, exam);
    expect(order.length).toBeGreaterThan(0);
    for (const c of order) expect(retrievability(c.fsrs, exam)).toBeLessThan(FINAL_DAYS_SAFE_R);
    // failed cards come back, and so may cards answered with Hard today
    expect(order.some((c) => c.id === 'n0')).toBe(true);

    const extra = buildExtraRound({ cards, now: evening, exam, doneToday });
    expect(extra.map((c) => c.id)).toEqual(order.slice(0, 10).map((c) => c.id));

    const { mode } = buildDayQueue({ cards, now: evening, exam, reentry: false, limit: 40, newAllowed: 0, dailyTarget: 40 });
    expect(mode).toBe('final');
  });

  it('does not repeat a card within a few minutes', () => {
    const c = newCard('x');
    c.fsrs = rate(c.fsrs, Rating.Again, evening).card;
    expect(orderFinalSprint([c], addMs(evening, 60_000), exam)).toHaveLength(0);
    expect(orderFinalSprint([c], addMs(evening, 10 * 60_000), exam)).toHaveLength(1);
  });
});

describe('Live-Prognose (Phase 2)', () => {
  it('more minutes per day → higher predicted exam recall, deterministic and fast', () => {
    const now = T0;
    const exam = addDays(T0, 10);
    const cards: SchedCard[] = [
      ...Array.from({ length: 150 }, (_, i) => newCard(`n${i}`, { weight: ((i % 3) + 1) as Weight, createdAt: addMs(T0, i) })),
      ...Array.from({ length: 150 }, (_, i) => reviewCard(`r${i}`, { stability: 2 + (i % 20), ago: 1 + (i % 15) })),
    ];
    const t0 = performance.now();
    const low = forecastExamRecall({ cards, now, exam, perDay: 20, todayRemaining: 20 });
    const high = forecastExamRecall({ cards, now, exam, perDay: 80, todayRemaining: 80 });
    const ms = performance.now() - t0;
    expect(high.withPlan).toBeGreaterThan(low.withPlan);
    expect(low.withPlan).toBeGreaterThan(low.withoutReview);
    expect(forecastExamRecall({ cards, now, exam, perDay: 20, todayRemaining: 20 }).withPlan).toBe(low.withPlan);
    expect(ms).toBeLessThan(3000);
  });
});

describe('Live-Prognose im Endspurt', () => {
  it('counts same-day repeats when the exam is tomorrow', () => {
    const afternoon = new Date(2027, 0, 4, 13, 0);
    const exam = new Date(2027, 0, 5, 8, 0);
    const cards: SchedCard[] = Array.from({ length: 20 }, (_, i) => newCard(`n${i}`, { weight: 2, createdAt: addMs(T0, i) }));
    cards.forEach((c, k) => {
      c.fsrs = rate(c.fsrs, k % 2 ? Rating.Good : Rating.Again, addMs(afternoon, k * 8_000)).card;
    });
    const f = forecastExamRecall({ cards, now: addMs(afternoon, 60_000), exam, perDay: 60, todayRemaining: 60 });
    expect(f.withPlan).toBeGreaterThan(f.withoutReview);
  });
});

it('counts only answers finished before the exam and before the learning day ends', () => {
  const cards = Array.from({ length: 50 }, (_, i) => newCard(String(i)));
  const input = { cards, now: T0, exam: addMs(T0, 16_000), perDay: 0, todayRemaining: 50 };
  const fast = forecastExamRecall(input).withPlan;
  expect(fast).toBeGreaterThan(0);
  expect(fast).toBeLessThanOrEqual(2 / cards.length);
  expect(forecastExamRecall({ ...input, msPerAnswer: 17_000 }).withPlan).toBe(0);
  expect(forecastExamRecall({ ...input, now: new Date(2027, 0, 4, 3, 59, 55) }).withPlan).toBe(0);
});
