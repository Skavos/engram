import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { newFsrsCard, rate, Rating, scheduler, type Grade } from '../scheduler';
import { addDays, addMs, DAY_MS } from '../time';
import type { Card, FsrsCard, ReviewLogEntry } from '../types';
import { whyForgotten, type Why } from '../why';

const START = new Date(2026, 10, 30, 18);
const DAYS = 28;
type Own = Pick<Card, 'id' | 'suspended' | 'freshSince' | 'topic'> & { fsrs: FsrsCard; n: number };

interface World {
  /** Share of the expected recall that is really there, by card and day. */
  real?: (card: Own, day: number) => number;
  /** Days without learning. */
  off?: (day: number) => boolean;
  cards?: number;
  days?: number;
}

/** Four weeks of learning, every due card once a day until it is known; the truth follows `real`. */
function learn(seed: number, { real = () => 1, off = () => false, cards: count = 150, days = DAYS }: World = {}) {
  const rng = createRng(seed);
  const cards: Own[] = Array.from({ length: count }, (_, n) => ({ id: `c${n}`, n, suspended: false, topic: `T${n % 10}`, fsrs: newFsrsCard(START) }));
  const logs: ReviewLogEntry[] = [];
  let now = START;
  for (let day = 0; day < days; day++) {
    if (off(day)) continue;
    now = addDays(START, day);
    for (const c of cards) {
      const fresh = !c.fsrs.last_review;
      if (fresh ? c.n >= ((day + 1) * count) / 17 : addDays(c.fsrs.due, 0).getTime() > now.getTime() + DAY_MS / 3) continue;
      const known = rng() < (fresh ? 0.5 : scheduler.forgetting_curve((now.getTime() - c.fsrs.last_review!.getTime()) / DAY_MS, c.fsrs.stability) * real(c, day));
      const answer = (grade: Grade) => {
        const r = rate(c.fsrs, grade, now);
        c.fsrs = r.card;
        logs.push({ ...r.log, cardId: c.id, deckId: 'd', sessionId: 's' });
        now = addMs(now, 20_000);
      };
      answer(known ? Rating.Good : Rating.Again);
      if (!known) answer(Rating.Good);
    }
  }
  return { cards, logs, now, why: whyForgotten(logs, cards, now) };
}

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const verdicts = (w: World) => SEEDS.map((s) => learn(s, w).why);
const share = (all: Why[], ...v: Array<Why['verdict']>) => all.filter((w) => v.includes(w.verdict)).length / all.length;

describe('Woran hakt es?', () => {
  it('finds nothing where nothing is wrong', () => {
    const all = verdicts({});
    expect(share(all, 'fine', 'better')).toBeGreaterThanOrEqual(0.9);
    for (const w of all) expect(Math.abs(w.known - w.expected)).toBeLessThan(0.08);
  });
  it('tells a bad day from the rest', () => {
    const all = verdicts({ cards: 340, real: (_, day) => (day === DAYS - 1 ? 0.5 : 1) });
    expect(share(all, 'day')).toBeGreaterThanOrEqual(0.8);
    for (const w of all.filter((x) => x.verdict === 'day')) expect(w.last!.known).toBeLessThan(w.last!.usual);
  });
  it('finds single cards that do not stick, and mostly the right ones', () => {
    const hard = (n: number) => n % 17 === 3;
    const all = verdicts({ real: (c) => (hard(c.n) ? 0.2 : 1) });
    expect(share(all, 'cards')).toBeGreaterThanOrEqual(0.7);
    const named = all.flatMap((w) => w.tough.map((c) => Number(c.id.slice(1))));
    expect(named.filter(hard).length / named.length).toBeGreaterThan(0.7);
    for (const w of all) for (const c of w.tough) expect(c.missed).toBeGreaterThan(0);
  });
  it('names the topic in which most is missing', () => {
    const all = verdicts({ real: (c) => (c.topic === 'T4' ? 0.5 : 1) });
    expect(share(all, 'topic')).toBeGreaterThanOrEqual(0.7);
    for (const w of all) if (w.topic) expect(w.topic).toBe('T4');
  });
  it('sees a deck that is forgotten faster as a whole', () => {
    expect(share(verdicts({ real: () => 0.75 }), 'deck')).toBeGreaterThanOrEqual(0.8);
  });
  it('sees that the cards came late', () => {
    expect(share(verdicts({ off: (day) => day % 5 !== 0 && day !== DAYS - 1 }), 'time')).toBeGreaterThanOrEqual(0.8);
  });
  it('says so when there are too few answers', () => {
    expect(learn(1, { cards: 20, days: 5 }).why).toMatchObject({ verdict: 'few', tough: [], topic: undefined });
    expect(whyForgotten([], [], START)).toMatchObject({ verdict: 'few', n: 0, last: null });
  });
  it('counts the first answer of a day only, no suspended cards and nothing from before a card was reworded', () => {
    const { cards, logs, now, why } = learn(3);
    const again = logs.filter((l) => l.rating === Rating.Again).map((l) => ({ ...l, review: addMs(l.review, 60_000) }));
    expect(whyForgotten([...logs, ...again], cards, now)).toEqual(why);
    const some = whyForgotten(logs, cards.map((c) => ({ ...c, suspended: c.n % 2 === 0 })), now);
    expect(some.n).toBeLessThan(why.n);
    expect(whyForgotten(logs, cards.map((c) => ({ ...c, freshSince: now })), now).n).toBeLessThan(5);
  });
});
