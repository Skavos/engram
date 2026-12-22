import { describe, expect, it } from 'vitest';
import { newFsrsCard } from '../scheduler';
import { canImprove, cardsToImprove, changeLimit, hardestFirst, improvePrompt, oftenForgotten, shortId, toSuggestions, worthChecking } from '../improve';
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
    const plain = improvePrompt('Biologie', [card(1)]);
    expect(plain).toContain(`"id":"${shortId(id(1))}"`);
    expect(plain).not.toContain(id(1));
    expect(plain).not.toMatch(/vergessen|Lücke|steps/);
    const leech = improvePrompt('Biologie', [card(1, { front: 'Die **[…]** atmet.', fsrs: { ...newFsrsCard(T0), lapses: 5, reps: 20 } })]);
    expect(leech).toContain('"vergessen":5');
    expect(leech).toContain('Lücke');
  });

  it('calls a card difficult only when it is forgotten often and in a good share of its reviews', () => {
    const f = (lapses: number, reps: number, lapseBaseline = 0) => card(1, { lapseBaseline, fsrs: { ...newFsrsCard(T0), lapses, reps } });
    expect(oftenForgotten(f(3, 15))).toBe(true);
    expect(oftenForgotten(f(1, 3))).toBe(false);
    expect(oftenForgotten(f(2, 5))).toBe(false);
    expect(oftenForgotten(f(3, 40))).toBe(false); // 7 % is better than the goal
    expect(oftenForgotten(f(6, 20, 6))).toBe(false); // improved since
    expect(improvePrompt('Biologie', [f(1, 3)])).not.toContain('vergessen');
  });

  it('limits how many cards may change', () => {
    const many = (n: number, over: Partial<Card> = {}) => Array.from({ length: n }, (_, i) => card(i, over));
    const hard = { fsrs: { ...newFsrsCard(T0), lapses: 5, reps: 20 } };
    expect(changeLimit(many(177))).toBe(25);
    expect(changeLimit(many(40))).toBe(8);
    expect(changeLimit(many(3))).toBe(3);
    expect(changeLimit(many(12, hard))).toBe(12); // only the ones that keep slipping were chosen
    expect(changeLimit(many(60, hard))).toBe(25);
    expect(improvePrompt('Biologie', many(177))).toContain('höchstens 25 Karten');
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
