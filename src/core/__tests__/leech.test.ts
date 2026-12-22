import { describe, expect, it } from 'vitest';
import { createEmptyCard, Rating, State } from 'ts-fsrs';
import { contentChanged, slippingCards } from '../leech';
import type { Card } from '../types';

const T0 = new Date('2026-12-01T10:00:00Z');
const ID = 'k';
type Own = Pick<Card, 'id' | 'fsrs' | 'suspended' | 'lapseBaseline'>;
const card = (over: Partial<Own> = {}): Own => ({ id: ID, fsrs: createEmptyCard(T0), suspended: false, ...over });

describe('leech', () => {
  it('counts forgetting only after a gap of a week, and only if it happens often', () => {
    // Reviews as [days since the one before, known?]
    const run = (reviews: Array<[number, boolean]>, over: Partial<Own> = {}) => {
      let t = T0.getTime();
      let lapses = 0;
      const logs = reviews.map(([days, known], i) => {
        t += days * 86_400_000;
        const state = i === 0 ? State.New : days < 1 ? State.Relearning : State.Review;
        if (state === State.Review && !known) lapses++;
        return { cardId: ID, review: new Date(t), state, rating: known ? Rating.Good : Rating.Again };
      });
      const c = card({ fsrs: { ...createEmptyCard<Own['fsrs']>(T0), lapses }, ...over });
      return slippingCards([c], [...logs].reverse()).get(ID);
    };
    const early: Array<[number, boolean]> = [[0, false], [1, false], [2, false], [3, false], [4, false]];
    expect(run(early)).toBeUndefined();
    expect(run([...early, [10, false]])).toBeUndefined(); // once is not often
    expect(run([...early, [6.8, false], [0.01, true], [3, true], [9, false]])).toBe(2);
    expect(run([[0, true], ...Array.from({ length: 12 }, (_, i): [number, boolean] => [10, i > 1])])).toBeUndefined(); // 2 of 12
    expect(run([[0, true], [8, false], [8, false]], { suspended: true })).toBeUndefined();
    // Reworded after the first two lapses: only later ones count.
    const twice: Array<[number, boolean]> = [[0, true], [8, false], [8, false]];
    expect(run(twice)).toBe(2);
    expect(run(twice, { lapseBaseline: 2 })).toBeUndefined();
    expect(run([...twice, [8, false], [8, false]], { lapseBaseline: 2 })).toBe(2);
  });

  it('does not count what is marked as not counting', () => {
    const at = (d: number) => new Date(T0.getTime() + d * 86_400_000);
    const log = (d: number, rating: Rating) => ({ cardId: ID, review: at(d), state: State.Review, rating });
    expect(slippingCards([card()], [log(0, Rating.Good), log(10, Rating.Manual), log(12, Rating.Again), log(20, Rating.Again)]).get(ID)).toBe(2);
  });
  it('treats only question, answer and steps as content', () => {
    const a = { front: 'F', back: 'B', steps: ['1', '2'] };
    expect(contentChanged(a, { ...a })).toBe(false);
    expect(contentChanged(a, { ...a, back: 'B2' })).toBe(true);
    expect(contentChanged(a, { ...a, steps: ['1', '3'] })).toBe(true);
  });
});
