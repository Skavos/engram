import { describe, expect, it } from 'vitest';
import { buildDayQueue, halfNew, orderForToday } from '../queue';
import { isNew } from '../scheduler';
import { addDays } from '../time';
import { newCard, reviewCard, T0 } from './helpers';

/** §3.6: at most half of a round is new as long as known cards are waiting. */
const news = (n: number, weight: 1 | 2 | 3 = 1) => Array.from({ length: n }, (_, i) => newCard(`n${i}`, { weight }));
const known = (n: number) => Array.from({ length: n }, (_, i) => reviewCard(`r${i}`, { stability: 3 + i / 10, ago: 5 }));
const fresh = (cards: { fsrs: Parameters<typeof isNew>[0] }[]) => cards.filter((c) => isNew(c.fsrs)).length;
const base = { now: T0, reentry: false, newAllowed: 24, dailyTarget: 60 };

describe('halfNew', () => {
  it('no beginning of the round is more than half new while known cards wait', () => {
    const out = halfNew([...news(40), ...known(12)]);
    for (let n = 1; n <= 24; n++) expect(fresh(out.slice(0, n)) * 2).toBeLessThanOrEqual(n);
    expect(fresh(out.slice(0, 24))).toBe(12);
  });

  it('loses nothing and keeps the order of new and of known cards', () => {
    const given = [...news(9), ...known(5)];
    const out = halfNew(given);
    expect(out).toHaveLength(given.length);
    expect(out.filter((c) => isNew(c.fsrs)).map((c) => c.id)).toEqual(news(9).map((c) => c.id));
    expect(out.filter((c) => !isNew(c.fsrs)).map((c) => c.id)).toEqual(known(5).map((c) => c.id));
  });

  it('changes nothing if known cards go first anyway or there are none', () => {
    const ids = (cards: { id: string }[]) => cards.map((c) => c.id);
    expect(ids(halfNew([...known(5), ...news(9)]))).toEqual(ids([...known(5), ...news(9)]));
    expect(ids(halfNew(news(9)))).toEqual(ids(news(9)));
  });

  it('counts the cards that already have their place', () => {
    expect(fresh(halfNew([...news(9), ...known(9)], { taken: news(4) }).slice(0, 4))).toBe(0);
  });
});

describe('a round before an exam', () => {
  it('is at most half new, although new cards bring more by the numbers', () => {
    const input = { ...base, cards: [...news(60), ...known(30)], exam: addDays(T0, 40), limit: 40 };
    expect(fresh(orderForToday(input).ordered.slice(0, 40))).toBeGreaterThan(30);
    expect(fresh(buildDayQueue(input).cards)).toBe(20);
  });

  it('still introduces very important cards in time', () => {
    // Seven days left: today and tomorrow are the last days for them.
    const { cards } = buildDayQueue({ ...base, cards: [...news(30, 3), ...known(30)], exam: addDays(T0, 7), limit: 40, dailyTarget: 30 });
    expect(fresh(cards)).toBe(30);
  });

  it('takes whatever helps most in the last two days', () => {
    const { cards, mode } = buildDayQueue({ ...base, cards: [...news(60), ...known(30)], exam: addDays(T0, 2), limit: 40 });
    expect(mode).toBe('final');
    expect(fresh(cards)).toBeGreaterThan(20);
  });
});
