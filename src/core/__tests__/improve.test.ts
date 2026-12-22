import { describe, expect, it } from 'vitest';
import { newFsrsCard } from '../scheduler';
import { canImprove, cardsToImprove, hardestFirst, improvePrompt, shortId, toSuggestions, worthChecking } from '../improve';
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
  it('leaves out cards with pictures', () => {
    expect(canImprove(card(1))).toBe(true);
    expect(canImprove(card(1, { back: 'Siehe ![](<herz.png>)' }))).toBe(false);
  });

  it('takes each card once and none that already waits with a suggestion', () => {
    const twin = card(4, { front: 'Frage 1', back: 'Antwort 1' });
    expect(cardsToImprove([card(1), card(2), card(3), twin], new Set([id(2)]), new Map()).map((c) => c.id)).toEqual([id(1), id(3)]);
  });

  it('takes suspended cards only when asked for, last, and none that is learned under the same text', () => {
    const off = card(1, { suspended: true });
    const same = card(4, { front: 'Frage 2', back: 'Antwort 2', suspended: true });
    const pick = (all: boolean) => cardsToImprove([off, card(2), same, card(3)], new Set(), new Map(), all).map((c) => c.id);
    expect(pick(false)).toEqual([id(2), id(3)]);
    expect(pick(true)).toEqual([id(2), id(3), id(1)]);
  });

  it('puts the hardest first: the ones that keep slipping, then by difficulty', () => {
    const f = (difficulty: number) => ({ ...newFsrsCard(T0), difficulty });
    const cards = [card(1, { fsrs: f(4) }), card(2, { fsrs: f(5) }), card(3, { fsrs: f(8) }), card(4, { fsrs: f(6) })];
    const slipping = new Map([[id(2), 2], [id(4), 5]]);
    expect(hardestFirst(cards, slipping).map((c) => c.id)).toEqual([4, 2, 3, 1].map(id));
  });

  it('writes a prompt with short ids and only the rules that apply', () => {
    const plain = improvePrompt('Biologie', [card(1)], new Map());
    expect(plain).toContain(`"id":"${shortId(id(1))}"`);
    expect(plain).not.toContain(id(1));
    expect(plain).not.toMatch(/vergessen|Lücke|steps|pausiert/);
    expect(improvePrompt('Biologie', [card(1, { suspended: true })], new Map())).toContain('"pausiert":true');
    const leech = improvePrompt('Biologie', [card(1, { front: 'Die **[…]** atmet.' })], new Map([[id(1), 5]]));
    expect(leech).toContain('"vergessen":5');
    expect(leech).toContain('Lücke');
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

  it('a suspended card is a suggestion even with the same text', () => {
    const off = [card(1, { suspended: true })];
    expect(toSuggestions([{ id: s(1), front: 'Frage 1', back: 'Antwort 1', why: 'fehlt sonst' }], off, 'd')).toMatchObject([{ revises: id(1), why: 'fehlt sonst' }]);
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
