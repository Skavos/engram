import { describe, expect, it } from 'vitest';
import { curvePath, forgettingCurves, todayAt } from '../curves';
import { newFsrsCard, GRADES, rate } from '../scheduler';
import { addDays } from '../time';
import { nextTone, TONES, type Tone } from '../tones';

const now = new Date('2026-12-21T10:00:00');
const learned = (daysAgo: number, times = 1) => {
  let f = newFsrsCard(addDays(now, -60));
  for (let i = times; i > 0; i--) f = rate(f, GRADES.good, addDays(now, -daysAgo * i)).card;
  return { fsrs: f, suspended: false };
};

describe('Vergessenskurven', () => {
  it('begin at 100 % where the card was last learned, and all of that is in the picture', () => {
    const curves = forgettingCurves([learned(5), learned(20, 2), learned(0)], now);
    for (const c of curves) expect(c.recall[0]).toBeCloseTo(1, 6);
    expect(curves.map((c) => Math.round(c.start)).sort((a, b) => a - b)).toEqual([-20, -5, 0]);
    expect(todayAt(curves)).toBeCloseTo(20 / 50, 2); // one scale: 20 days back, 30 ahead
    const xs = curves.map((c) => Number(/^M([\d.]+) 0\.00/.exec(curvePath(c, curves))![1]));
    expect(Math.min(...xs)).toBeCloseTo(0, 1);
    expect(Math.max(...xs)).toBeCloseTo(40, 1);
    // A long past does not squeeze the way to the exam.
    expect(todayAt(forgettingCurves([learned(50)], now, addDays(now, 1)))).toBe(0.5);
  });
  it('fall and never rise; a card repeated more often stays higher', () => {
    const [weak] = forgettingCurves([learned(5)], now);
    const [strong] = forgettingCurves([learned(5, 4)], now);
    for (const { recall } of [weak!, strong!]) recall.forEach((r, i) => i && expect(r).toBeLessThanOrEqual(recall[i - 1]!));
    expect(strong!.recall.at(-1)!).toBeGreaterThan(weak!.recall.at(-1)!);
  });
  it('leaves out new and suspended cards and keeps an even sample incl. both extremes', () => {
    expect(forgettingCurves([{ fsrs: newFsrsCard(now), suspended: false }, { ...learned(2), suspended: true }], now)).toEqual([]);
    const many = Array.from({ length: 100 }, (_, i) => learned(1 + (i % 9), 1 + (i % 5)));
    const curves = forgettingCurves(many, now);
    const ends = forgettingCurves(many.slice(0, 1), now).length && many.map((c) => forgettingCurves([c], now)[0]!.recall.at(-1)!);
    expect(curves.length).toBe(18);
    expect(curves[0]!.recall.at(-1)).toBe(Math.min(...(ends as number[])));
    expect(curves.at(-1)!.recall.at(-1)).toBe(Math.max(...(ends as number[])));
  });
  it('draws 100 % at the top and 0 % at the bottom, in every deck', () => {
    const [c] = forgettingCurves([learned(5)], now);
    expect(curvePath({ ...c!, recall: c!.recall.map(() => 0.75) }).endsWith('L100.00 25.00')).toBe(true);
  });
});

it('gives six decks six colours, then starts over', () => {
  const decks: Array<{ tone?: Tone }> = [];
  for (let i = 0; i < 7; i++) decks.push({ tone: nextTone(decks) });
  expect(decks.slice(0, 6).map((d) => d.tone)).toEqual([...TONES]);
  expect(decks[6]!.tone).toBe(TONES[0]);
});
