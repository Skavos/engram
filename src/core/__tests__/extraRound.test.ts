import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { createRng } from '../rng';
import { addDays, addMs, dayKey } from '../time';
import { isDue, isNew, rate, retrievability, State } from '../scheduler';
import { buildDayQueue, buildExtraRound, EXTRA_MAX_R, EXTRA_ROUND_SIZE, EXTRA_SOON_DAYS } from '../queue';
import { newCardsPerDay } from '../goal';
import type { SchedCard, Weight } from '../types';
import { newCard, reviewCard, T0 } from './helpers';

function category(c: SchedCard, now: Date): 1 | 2 | 3 {
  if (isNew(c.fsrs)) return 2;
  if (isDue(c.fsrs, now)) return 1;
  return 3;
}

describe('Extra-Runde (§3.7)', () => {
  it('after the daily goal: order due → new → soon due, nothing already rated Good/Easy today', () => {
    const rng = createRng(99);
    const now = addDays(T0, 30);
    const cards: SchedCard[] = [];
    for (let i = 0; i < 40; i++) {
      cards.push(reviewCard(`due${i}`, { stability: 1 + rng() * 6, ago: 8 + Math.floor(rng() * 4), now, weight: 2 }));
    }
    for (let i = 0; i < 8; i++) {
      cards.push(newCard(`new${i}`, { weight: ((i % 3) + 1) as Weight, topic: i < 4 ? 'A' : 'B', createdAt: addMs(T0, i) }));
    }
    for (let i = 0; i < 10; i++) {
      cards.push(reviewCard(`soon${i}`, { stability: 6 + i, ago: 3 + (i % 3), now, weight: 1 }));
    }
    cards.push(reviewCard('fresh', { stability: 300, ago: 1, now })); // R > 0.95 → not worth it

    // The daily goal (small on purpose) is done: walk the day queue, answer everything.
    const goal = 12;
    const { cards: dayQueue } = buildDayQueue({
      cards,
      now,
      exam: null,
      reentry: false,
      limit: goal,
      newAllowed: newCardsPerDay(goal),
      dailyTarget: goal,
    });
    const doneToday = new Set<string>();
    dayQueue.forEach((c, k) => {
      const t = addMs(now, k * 8_000);
      const grade = k % 4 === 3 ? Rating.Again : k % 5 === 0 ? Rating.Easy : Rating.Good;
      c.fsrs = rate(c.fsrs, grade, t).card;
      if (grade === Rating.Good || grade === Rating.Easy) doneToday.add(c.id);
    });
    expect(dayKey(now)).toBe(dayKey(addMs(now, goal * 8_000)));

    const later = addMs(now, 30 * 60_000);
    const extra = buildExtraRound({ cards, now: later, exam: null, doneToday });
    expect(extra.length).toBe(EXTRA_ROUND_SIZE);
    for (const c of extra) expect(doneToday.has(c.id)).toBe(false);

    const cats = extra.map((c) => category(c, later));
    for (let i = 1; i < cats.length; i++) expect(cats[i]!).toBeGreaterThanOrEqual(cats[i - 1]!);

    // a second extra round right away – still nothing rated Good/Easy today
    const second = buildExtraRound({ cards, now: later, exam: null, doneToday, size: 100 });
    for (const c of second) {
      expect(doneToday.has(c.id)).toBe(false);
      if (c.fsrs.state === State.Review) expect(retrievability(c.fsrs, later)).toBeLessThanOrEqual(EXTRA_MAX_R);
    }
    expect(second.find((c) => c.id === 'fresh')).toBeUndefined();
  });

  it('when the due backlog is used up: new cards (by weight) and then soon-due cards by lowest R', () => {
    const now = addDays(T0, 10);
    const cards: SchedCard[] = [
      newCard('n1', { weight: 1, createdAt: addMs(T0, 1) }),
      newCard('n3', { weight: 3, createdAt: addMs(T0, 2) }),
      newCard('n2', { weight: 2, createdAt: addMs(T0, 3) }),
      reviewCard('s-high', { stability: 9, ago: 1, now }),
      reviewCard('s-low', { stability: 5, ago: 3, now }),
      reviewCard('s-mid', { stability: 8, ago: 3, now }),
      reviewCard('far', { stability: 60, ago: 10, now }), // due in ~50 days → not “soon”
    ];
    const ids = buildExtraRound({ cards, now, exam: null, doneToday: new Set() }).map((c) => c.id);
    expect(ids.slice(0, 3)).toEqual(['n3', 'n2', 'n1']);
    const soon = ids.slice(3);
    expect(soon).not.toContain('far');
    expect(soon[0]).toBe('s-low');
    for (let i = 1; i < soon.length; i++) {
      const a = cards.find((c) => c.id === soon[i - 1])!;
      const b = cards.find((c) => c.id === soon[i])!;
      expect(retrievability(a.fsrs, now)).toBeLessThanOrEqual(retrievability(b.fsrs, now));
    }
    expect(EXTRA_SOON_DAYS).toBeGreaterThan(0);
  });

  it('returns an empty round when nothing useful is left', () => {
    const now = addDays(T0, 1);
    const cards = [reviewCard('fresh', { stability: 300, ago: 0, now })];
    expect(buildExtraRound({ cards, now, exam: null, doneToday: new Set() })).toEqual([]);
  });
});
