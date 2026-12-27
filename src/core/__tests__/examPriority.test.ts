import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { createRng } from '../rng';
import { addDays, addMs, calendarDaysBetween } from '../time';
import { isNew, rate, retrievability } from '../scheduler';
import { eligibleCards, orderByDue } from '../queue';
import { examGain, importance, orderByExamPriority, W3_INTRO_LEAD_DAYS } from '../priority';
import type { SchedCard, Weight } from '../types';
import { newCard, reviewCard, T0 } from './helpers';

const CARDS = 300;
const DAYS = 14;
const LIMIT = 30;

interface SimResult {
  weightedExamR: number;
  introducedOn: Map<string, Date>;
  cards: SchedCard[];
}

function simulate(strategy: 'gain' | 'due', seed: number): SimResult {
  const setup = createRng(seed);
  const outcome = createRng(seed * 7919 + 1);
  const exam = addDays(T0, DAYS);
  const cards: SchedCard[] = [];
  for (let i = 0; i < CARDS; i++) {
    const u = setup();
    const weight: Weight = u < 0.2 ? 3 : u < 0.6 ? 2 : 1;
    cards.push(newCard(`c${i}`, { weight, createdAt: addMs(addDays(T0, -1), i) }));
  }
  const introducedOn = new Map<string, Date>();

  for (let d = 0; d < DAYS; d++) {
    const now = addDays(T0, d);
    const candidates = eligibleCards(cards, now);
    const ordered =
      strategy === 'gain'
        ? orderByExamPriority(candidates, now, exam, { dailyTarget: LIMIT })
        : orderByDue(candidates, now);
    ordered.slice(0, LIMIT).forEach((c, k) => {
      const t = addMs(now, k * 15_000);
      const pRecall = isNew(c.fsrs) ? 0.6 : retrievability(c.fsrs, t);
      if (isNew(c.fsrs)) introducedOn.set(c.id, t);
      const grade = outcome() < pRecall ? Rating.Good : Rating.Again;
      c.fsrs = rate(c.fsrs, grade, t).card;
    });
  }

  let sum = 0;
  let w = 0;
  for (const c of cards) {
    sum += importance(c.weight) * (isNew(c.fsrs) ? 0 : retrievability(c.fsrs, exam));
    w += importance(c.weight);
  }
  return { weightedExamR: sum / w, introducedOn, cards };
}

describe('Klausur-Priorität (§3.3)', () => {
  it('beats plain due order on weighted exam-day R and introduces all weight-3 cards ≥ 5 days early', () => {
    for (const seed of [1, 42, 2027]) {
      const gain = simulate('gain', seed);
      const due = simulate('due', seed);
      expect(gain.weightedExamR).toBeGreaterThan(due.weightedExamR);

      const exam = addDays(T0, DAYS);
      const w3 = gain.cards.filter((c) => c.weight === 3);
      expect(w3.length).toBeGreaterThan(0);
      for (const c of w3) {
        const intro = gain.introducedOn.get(c.id);
        expect(intro, `weight-3 card ${c.id} never introduced`).toBeDefined();
        expect(calendarDaysBetween(intro!, exam)).toBeGreaterThanOrEqual(W3_INTRO_LEAD_DAYS);
      }
    }
  });

  it('is deterministic for a fixed seed', () => {
    expect(simulate('gain', 7).weightedExamR).toBe(simulate('gain', 7).weightedExamR);
  });

  it('weights the gain and favours forgotten cards over safe ones', () => {
    const exam = addDays(T0, 10);
    const shaky = reviewCard('shaky', { stability: 4, ago: 8 });
    const safe = reviewCard('safe', { stability: 200, ago: 2 });
    expect(examGain(shaky, T0, exam)).toBeGreaterThan(examGain(safe, T0, exam));
    const heavy = { ...shaky, id: 'heavy', weight: 3 as Weight };
    expect(examGain(heavy, T0, exam)).toBeCloseTo(2 * examGain(shaky, T0, exam), 10);
  });

  it('pulls weight-3 new cards to the front when the 5-day deadline gets tight', () => {
    const exam = addDays(T0, 7); // intro still in time today and tomorrow
    const w3 = Array.from({ length: 12 }, (_, i) => newCard(`w3-${i}`, { weight: 3 }));
    const reviews = Array.from({ length: 30 }, (_, i) =>
      reviewCard(`r${i}`, { stability: 2, ago: 6, weight: 2 }),
    );
    const ordered = orderByExamPriority([...reviews, ...w3], T0, exam, { dailyTarget: 10 });
    expect(new Set(ordered.slice(0, 12).map((c) => c.id))).toEqual(new Set(w3.map((c) => c.id)));
  });

  it('puts missed cards first, then urgent very important ones, then cards known once, then the rest', () => {
    const missed = { ...newCard('missed'), fsrs: rate(newCard('missed').fsrs, Rating.Again, addDays(T0, -1)).card };
    const once = { ...newCard('once'), fsrs: rate(newCard('once').fsrs, Rating.Good, addDays(T0, -1)).card };
    const rest = [newCard('new', { weight: 3 }), reviewCard('due', { stability: 2, ago: 6, weight: 3 })];
    const ids = (days: number) => orderByExamPriority([...rest, once, missed], T0, addDays(T0, days), { dailyTarget: 10 }).map((c) => c.id);
    expect(ids(40).slice(0, 2)).toEqual(['missed', 'once']);
    expect(ids(6).slice(0, 3)).toEqual(['missed', 'new', 'once']);
  });

  it('lets new cards pass those known once if there are far more of them than time, so none stays unseen', () => {
    const once = { ...newCard('once'), fsrs: rate(newCard('once').fsrs, Rating.Good, addDays(T0, -1)).card };
    const missed = { ...newCard('missed'), fsrs: rate(newCard('missed').fsrs, Rating.Again, addDays(T0, -1)).card };
    const news = Array.from({ length: 60 }, (_, i) => newCard(`new${i}`));
    const first = (dailyTarget: number) => orderByExamPriority([...news, once, missed], T0, addDays(T0, 10), { dailyTarget }).map((c) => c.id);
    expect(first(20).slice(0, 2)).toEqual(['missed', 'once']); // 200 answers for 60 new cards
    expect(first(12)[0]).toBe('missed'); // 120: too few
    expect(first(12)[1]).toMatch(/^new/);
  });

  it('skips cards that are already safe for the exam in the last 3 days', () => {
    const exam = addDays(T0, 2);
    const safe = reviewCard('safe', { stability: 400, ago: 1 });
    const shaky = reviewCard('shaky', { stability: 3, ago: 4 });
    expect(retrievability(safe.fsrs, exam)).toBeGreaterThanOrEqual(0.94);
    const ordered = orderByExamPriority([safe, shaky], T0, exam, { dailyTarget: 10 });
    expect(ordered.map((c) => c.id)).toEqual(['shaky']);
  });
});
