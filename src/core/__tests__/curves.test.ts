import { describe, expect, it } from 'vitest';
import { curveFloor, curvePath, forgettingCurves } from '../curves';
import { newFsrsCard, GRADES, rate, retrievability } from '../scheduler';
import { addDays } from '../time';
import { nextTone, TONES, type Tone } from '../tones';

const now = new Date('2026-12-21T10:00:00');
const learned = (daysAgo: number, times = 1) => {
  let f = newFsrsCard(addDays(now, -60));
  for (let i = times; i > 0; i--) f = rate(f, GRADES.good, addDays(now, -daysAgo * i)).card;
  return { fsrs: f, suspended: false };
};

describe('Vergessenskurven', () => {
  it('all begin at 100 % in the same corner and end with the recall on the last day', () => {
    const cards = [learned(5), learned(20, 2), learned(0), learned(50)];
    const end = addDays(now, 10);
    const curves = forgettingCurves(cards, now, end);
    for (const c of curves) {
      expect(c[0]).toBeCloseTo(1, 6);
      expect(curvePath(c, 0.3)).toMatch(/^M0\.00 0\.00L/);
    }
    expect(curves.map((c) => c.at(-1))).toEqual(cards.map((c) => retrievability(c.fsrs, end)).sort((a, b) => a - b));
  });
  it('fall and never rise; a card repeated more often stays higher', () => {
    const [weak] = forgettingCurves([learned(5)], now);
    const [strong] = forgettingCurves([learned(5, 4)], now);
    for (const c of [weak!, strong!]) c.forEach((r, i) => i && expect(r).toBeLessThanOrEqual(c[i - 1]!));
    expect(strong!.at(-1)!).toBeGreaterThan(weak!.at(-1)!);
  });
  it('leaves out new and suspended cards and keeps an even sample incl. both extremes', () => {
    expect(forgettingCurves([{ fsrs: newFsrsCard(now), suspended: false }, { ...learned(2), suspended: true }], now)).toEqual([]);
    const many = Array.from({ length: 100 }, (_, i) => learned(1 + (i % 9), 1 + (i % 5)));
    const curves = forgettingCurves(many, now);
    const ends = forgettingCurves(many.slice(0, 1), now).length && many.map((c) => forgettingCurves([c], now)[0]!.at(-1)!);
    expect(curves.length).toBe(12);
    expect(curves[0]!.at(-1)).toBe(Math.min(...(ends as number[])));
    expect(curves.at(-1)!.at(-1)).toBe(Math.max(...(ends as number[])));
  });
  it('draws 100 % at the top and 30 % at the bottom, further down only if needed', () => {
    expect(curvePath([1, 0.65], curveFloor([[1, 0.65]]))).toBe('M0.00 0.00L100.00 50.00');
    expect(curveFloor([[1, 0.9], [0.8, 0.1]])).toBe(0.1);
  });
});

it('gives six decks six colours, then starts over', () => {
  const decks: Array<{ tone?: Tone }> = [];
  for (let i = 0; i < 7; i++) decks.push({ tone: nextTone(decks) });
  expect(decks.slice(0, 6).map((d) => d.tone)).toEqual([...TONES]);
  expect(decks[6]!.tone).toBe(TONES[0]);
});
