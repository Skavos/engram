import { describe, expect, it } from 'vitest';
import { buildFullRound } from '../queue';
import { importance } from '../priority';
import { rate, Rating, retrievability } from '../scheduler';
import { MIX_GROUP } from '../session';
import { addMs } from '../time';
import { newCard, reviewCard, T0 } from './helpers';

const MIN = 60_000;

describe('Alle durchgehen (§10)', () => {
  const deck = () => [
    ...Array.from({ length: 12 }, (_, i) => reviewCard(`r${i}`, { stability: 5 + i * 20, ago: 1 + (i % 4) })),
    newCard('neu'),
    { ...reviewCard('aus', { stability: 5, ago: 5 }), suspended: true },
  ];

  it('takes every active card once, also safe ones and ones reviewed a moment ago', () => {
    const cards = deck();
    cards[3]!.fsrs = rate(cards[3]!.fsrs, Rating.Good, addMs(T0, -MIN)).card;
    const ids = buildFullRound({ cards, now: T0 }).map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(cards.filter((c) => !c.suspended).map((c) => c.id).sort());
  });

  it('goes from shaky to safe after the warm-up, group by group', () => {
    const cards = Array.from({ length: 42 }, (_, i) => reviewCard(`r${i}`, { stability: 5 + i * 7, ago: 1 + (i % 4) }));
    const r = buildFullRound({ cards, now: T0 }).map((c) => retrievability(c.fsrs, T0));
    const core = r.slice(2);
    for (let i = MIX_GROUP; i < core.length; i += MIX_GROUP) {
      expect(Math.max(...core.slice(i - MIX_GROUP, i))).toBeLessThanOrEqual(Math.min(...core.slice(i, i + MIX_GROUP)));
    }
    expect(Math.min(...r.slice(0, 2))).toBeGreaterThanOrEqual(Math.max(...core));
  });

  it('resumes with what is left; a missed card stays until it is known', () => {
    const cards = deck();
    const later = addMs(T0, 10 * MIN);
    cards[0]!.fsrs = rate(cards[0]!.fsrs, Rating.Good, addMs(T0, MIN)).card;
    cards[1]!.fsrs = rate(cards[1]!.fsrs, Rating.Again, addMs(T0, 2 * MIN)).card;
    const ids = buildFullRound({ cards, now: later, since: T0, missed: new Set(['r1']) }).map((c) => c.id);
    expect(ids).not.toContain('r0');
    expect(ids).toContain('r1');
    expect(ids).toHaveLength(12);
  });
});

it('weights stay in order but count less than 1 / 2 / 3', () => {
  expect([1, 2, 3].map((w) => importance(w as 1 | 2 | 3))).toEqual([1, 1.5, 2]);
});
