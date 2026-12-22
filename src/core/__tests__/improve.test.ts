import { describe, expect, it } from 'vitest';
import { newFsrsCard } from '../scheduler';
import { canImprove, cursorOf, improvePrompt, nextPortion, PORTION, shortId, toSuggestions } from '../improve';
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

  it('walks through all cards once, also when some were created at the same moment', () => {
    const cards = Array.from({ length: PORTION * 2 + 7 }, (_, i) => card(i)).reverse();
    const seen: string[] = [];
    let cursor;
    for (;;) {
      const p = nextPortion(cards, cursor);
      expect(p.from).toBe(seen.length);
      if (!p.cards.length) break;
      seen.push(...p.cards.map((c) => c.id));
      cursor = cursorOf(p.cards.at(-1)!);
    }
    expect(seen).toHaveLength(cards.length);
    expect(new Set(seen).size).toBe(cards.length);
  });

  it('writes a prompt with short ids and only the rules that apply', () => {
    const plain = improvePrompt('Biologie', [card(1)]);
    expect(plain).toContain(`"id":"${shortId(id(1))}"`);
    expect(plain).not.toContain(id(1));
    expect(plain).not.toMatch(/hakt|Lücke|steps/);
    const leech = improvePrompt('Biologie', [card(1, { front: 'Die **[…]** atmet.', fsrs: { ...newFsrsCard(T0), lapses: 5 } })]);
    expect(leech).toContain('"hakt":true');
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
