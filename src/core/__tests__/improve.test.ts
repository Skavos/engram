import { describe, expect, it } from 'vitest';
import { Rating, State } from 'ts-fsrs';
import { newFsrsCard } from '../scheduler';
import { canImprove, cardsToImprove, hardestFirst, improvePrompt, oftenForgotten, shortId, toSuggestions, worthChecking } from '../improve';
import type { Card } from '../types';

const T0 = new Date('2026-12-01T10:00:00Z');
const id = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
const card = (n: number, over: Partial<Card> = {}): Card => ({
  id: id(n),
  deckId: 'd',
  front: `Frage ${n}`,
  back: `Antwort ${n}`,
  weight: 1,
  fsrs: newFsrsCard(T0),
  suspended: false,
  createdAt: new Date(T0.getTime() + Math.floor(n / 3)), // some share the same moment
  ...over,
});

describe('Karten verbessern: Auswahl', () => {
  it('leaves out suspended cards and cards with pictures', () => {
    expect(canImprove(card(1))).toBe(true);
    expect(canImprove(card(1, { suspended: true }))).toBe(false);
    expect(canImprove(card(1, { back: 'Siehe ![](<herz.png>)' }))).toBe(false);
  });

  it('takes each card once and none that already waits with a suggestion', () => {
    const twin = card(4, { front: 'Frage 1', back: 'Antwort 1' });
    expect(cardsToImprove([card(1), card(2), card(3), twin], new Set([id(2)])).map((c) => c.id)).toEqual([id(1), id(3)]);
  });

  it('puts the hardest first: forgotten most often since the last edit, then by difficulty', () => {
    const f = (lapses: number, difficulty: number) => ({ ...newFsrsCard(T0), lapses, difficulty });
    const cards = [
      card(1, { fsrs: f(0, 4) }),
      card(2, { fsrs: f(2, 5) }),
      card(3, { fsrs: f(0, 8) }),
      card(4, { fsrs: f(6, 9), lapseBaseline: 6 }), // reworded since
      card(5, { fsrs: f(5, 6) }),
    ];
    expect(hardestFirst(cards).map((c) => c.id)).toEqual([5, 2, 4, 3, 1].map(id));
  });

  it('writes a prompt with short ids and only the rules that apply', () => {
    const plain = improvePrompt('Biologie', [card(1)], new Map());
    expect(plain).toContain(`"id":"${shortId(id(1))}"`);
    expect(plain).not.toContain(id(1));
    expect(plain).not.toMatch(/vergessen|Lücke|steps/);
    const leech = improvePrompt('Biologie', [card(1, { front: 'Die **[…]** atmet.' })], new Map([[id(1), 5]]));
    expect(leech).toContain('"vergessen":5');
    expect(leech).toContain('Lücke');
  });

  it('counts forgetting only after a gap of a week, and only if it happens often', () => {
    // Reviews as [days since the one before, known?]
    const run = (reviews: Array<[number, boolean]>, over: Partial<Card> = {}) => {
      let t = T0.getTime();
      let lapses = 0;
      const logs = reviews.map(([days, known], i) => {
        t += days * 86_400_000;
        const state = i === 0 ? State.New : days < 1 ? State.Relearning : State.Review;
        if (state === State.Review && !known) lapses++;
        return { cardId: id(1), review: new Date(t), state, rating: known ? Rating.Good : Rating.Again };
      });
      const c = card(1, { fsrs: { ...newFsrsCard(T0), lapses }, ...over });
      return oftenForgotten([c], [...logs].reverse()).get(id(1));
    };
    const early: Array<[number, boolean]> = [[0, false], [1, false], [2, false], [3, false], [4, false]];
    expect(run(early)).toBeUndefined();
    expect(run([...early, [10, false]])).toBeUndefined(); // once is not often
    expect(run([...early, [6.8, false], [0.01, true], [3, true], [9, false]])).toBe(2);
    expect(run([[0, true], ...Array.from({ length: 12 }, (_, i): [number, boolean] => [10, i > 1])])).toBeUndefined(); // 2 of 12
    // Reworded after the first two lapses: only later ones count.
    const twice: Array<[number, boolean]> = [[0, true], [8, false], [8, false]];
    expect(run(twice)).toBe(2);
    expect(run(twice, { lapseBaseline: 2 })).toBeUndefined();
    expect(run([...twice, [8, false], [8, false]], { lapseBaseline: 2 })).toBe(2);
  });

  it('does not count what is marked as not counting', () => {
    const at = (d: number) => new Date(T0.getTime() + d * 86_400_000);
    const log = (d: number, rating: Rating) => ({ cardId: id(1), review: at(d), state: State.Review, rating });
    expect(oftenForgotten([card(1)], [log(0, Rating.Good), log(10, Rating.Manual), log(12, Rating.Again), log(20, Rating.Again)]).get(id(1))).toBe(2);
  });
});

describe('Karten verbessern: Antwort zuordnen', () => {
  const cards = [card(1, { topic: 'Zelle', source: { doc: 'VL1', page: 3 } }), card(2), card(3)];
  const s = (n: number) => shortId(id(n));

  it('one entry changes the card, several entries split it', () => {
    const r = toSuggestions(
      [
        { id: s(1), front: 'Besser?', back: 'Ja.', why: 'klarer' },
        { id: s(2), front: 'Teil A', back: 'A' },
        { id: s(2), front: 'Teil B', back: 'B' },
      ],
      cards,
      'd',
    );
    expect(r[0]).toMatchObject({ revises: id(1), front: 'Besser?', why: 'klarer', topic: 'Zelle', source: { doc: 'VL1', page: 3 } });
    expect(r[0]!.split).toBeUndefined();
    expect(r.slice(1).map((x) => [x.revises, x.split])).toEqual([
      [id(2), true],
      [id(2), true],
    ]);
  });

  it('drops unchanged cards; additions next to an unchanged card are new cards', () => {
    expect(toSuggestions([{ id: s(1), front: 'Frage 1', back: 'Antwort 1' }], cards, 'd')).toEqual([]);
    const r = toSuggestions(
      [
        { id: s(1), front: 'Frage 1', back: 'Antwort 1' },
        { id: s(1), front: 'Zusatz', back: 'Z' },
      ],
      cards,
      'd',
    );
    expect(r).toHaveLength(1);
    expect(r[0]).not.toHaveProperty('revises');
    expect(r[0]).not.toHaveProperty('split');
  });

  it('unknown ids and own numbering of a model are new cards', () => {
    const r = toSuggestions([{ id: '1', front: 'x', back: 'y' }, { id: 'ffffffff', front: 'x', back: 'y' }, { front: 'x', back: 'y' }], cards, 'd');
    expect(r.every((x) => !x.revises && x.deckId === 'd')).toBe(true);
  });

  it('keeps the solution steps when the model leaves them out', () => {
    const steps = card(4, { cardType: 'steps', steps: ['a', 'b'] });
    const [r] = toSuggestions([{ id: s(4), front: 'Klarer', back: 'Antwort 4' }], [steps], 'd');
    expect(r).toMatchObject({ type: 'steps', steps: ['a', 'b'] });
    expect(toSuggestions([{ id: s(4), front: 'Frage 4', back: 'Antwort 4' }], [steps], 'd')).toEqual([]);
  });
});

describe('Karten verbessern: nur prüfen, was sich ändert', () => {
  const differs = (a: string, b: string) => worthChecking({ front: a, back: 'x' }, { front: b, back: 'x' });
  it('drops punctuation, quotation marks, spaces and bold type', () => {
    expect(differs('Was ist ein **Reiz**?', 'Was ist ein Reiz')).toBe(false);
    expect(differs('Was heißt "Reiz"?', 'Was  heißt „Reiz“?')).toBe(false);
  });
  it('keeps everything that may change the meaning', () => {
    expect(differs('Wie groß ist $-x$?', 'Wie groß ist $x$?')).toBe(true);
    expect(differs('Was ist $P(A)$?', 'Was ist $p(A)$?')).toBe(true);
    expect(differs('Was ist ein Reiz?', 'Was ist kein Reiz?')).toBe(true);
    expect(worthChecking({ front: 'a', back: 'x', steps: ['1', '2'] }, { front: 'a', back: 'x', steps: ['1', '3'] })).toBe(true);
  });
});
