import { describe, expect, it } from 'vitest';
import { checkPrompt, readCheck } from '../check';
import { shortId } from '../improve';
import { newFsrsCard } from '../scheduler';
import type { Card } from '../types';

const T0 = new Date('2026-12-01T10:00:00Z');
const id = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
const s = (n: number) => shortId(id(n));
const card = (n: number, over: Partial<Card> = {}): Card => ({
  id: id(n),
  deckId: 'd',
  front: `Frage ${n}`,
  back: `Antwort ${n}`,
  weight: 1,
  fsrs: newFsrsCard(T0),
  suspended: false,
  createdAt: new Date(T0.getTime() + n),
  ...over,
});
const deck = { name: 'Nudges', kind: 'theorie' as const };

describe('Fehlende Karten finden: Prompt', () => {
  it('shows every card, so nothing that exists is reported as a gap', () => {
    const p = checkPrompt(deck, [card(1), card(2, { suspended: true }), card(3, { front: 'Was? ![](<a.png>)' })], [{ front: 'Wartet', back: 'x' }], ['Framing']);
    for (const t of [s(1), s(2), s(3), '"pausiert":true', 'Was? [Bild]', '"front":"Wartet"', '„Framing“']) expect(p).toContain(t);
    expect(p).not.toContain(id(1));
  });

  it('shortens answers only in very big decks and says so', () => {
    const long = 'x'.repeat(300);
    expect(checkPrompt(deck, [card(1, { back: long })], [], [])).toContain(long);
    const big = checkPrompt(deck, Array.from({ length: 401 }, (_, i) => card(i, { back: long })), [], []);
    expect(big).not.toContain(long);
    expect(big).toContain('gekürzt');
  });
});

describe('Fehlende Karten finden: Antwort', () => {
  const learned = card(2, { fsrs: { ...newFsrsCard(T0), reps: 5 } });
  const cards = [card(1), learned, card(3), card(4), card(5, { suspended: true }), card(6, { deckId: 'anders' })];
  const read = (entries: Parameters<typeof readCheck>[0]) => readCheck(entries, cards, 'd');

  it('of two cards asking the same, the one learned furthest stays – each card in one pair only', () => {
    const r = read([
      { id: s(2), same: s(1) },
      { id: s(1), same: s(3) },
      { id: s(3), same: s(3) },
      { id: s(3), same: s(5) },
      { id: s(3), same: s(6) },
    ]);
    expect(r.remarks).toMatchObject([{ revises: id(1), keeps: id(2), front: 'Frage 2' }]);
    expect(r.remarks).toHaveLength(1);
  });

  it('suggests an importance only where it differs and nothing else happens to the card', () => {
    const r = read([
      { id: s(1), importance: 3, why: 'Lernziel 3' },
      { id: s(3), importance: 1 },
      { id: s(4), importance: 2 },
      { id: s(4), front: 'Besser?', back: 'Ja' },
    ]);
    expect(r.remarks).toMatchObject([{ revises: id(1), importance: 3, why: 'Lernziel 3', front: 'Frage 1' }]);
    expect(r.remarks).toHaveLength(1);
    expect(r.items).toHaveLength(1);
  });

  it('a correction of an unknown, suspended or superfluous card does not become a new card', () => {
    const r = read([
      { id: 'ffffffff', front: 'x', back: 'y' },
      { id: s(5), front: 'x', back: 'y' },
      { id: s(1), front: 'x', back: 'y' },
      { id: s(1), same: s(2) },
      { front: 'Fehlt', back: 'y', importance: 2 },
    ]);
    expect(r.items).toEqual([{ front: 'Fehlt', back: 'y', importance: 2 }]);
  });

  it('joins the overview of a continued answer', () => {
    const o = (topic: string) => ({ overview: [{ topic, state: 'gut' as const }], read: [topic] });
    expect(read([o('A'), o('B')]).overview).toEqual({ topics: [{ topic: 'A', state: 'gut' }, { topic: 'B', state: 'gut' }], read: ['A', 'B'] });
    expect(read([]).overview).toBeNull();
  });
});
