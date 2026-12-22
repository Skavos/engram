import { describe, expect, it } from 'vitest';
import { shortId } from '../improve';
import { enoughTopics, knownTopics, planTopics, sameTopic, topicGroups, tooManyTopics, topicsPrompt } from '../topics';
import { newCard, reviewCard, T0 } from './helpers';

describe('Themen', () => {
  it('groups different spellings, keeps the order of the course and puts cards without a topic last', () => {
    const cards = [newCard('a'), newCard('b', { topic: 'Heuristiken' }), newCard('c', { topic: 'Framing' }), newCard('d', { topic: ' heuristiken ' })];
    expect(topicGroups(cards, T0).map((g) => [g.name, g.cards.map((c) => c.id)])).toEqual([
      ['Heuristiken', ['b', 'd']],
      ['Framing', ['c']],
      ['', ['a']],
    ]);
  });

  it('new cards count as not recallable, suspended ones not at all', () => {
    const known = reviewCard('a', { stability: 100, ago: 0, topic: 'X' });
    const [g] = topicGroups([known, newCard('b', { topic: 'X' }), { ...newCard('c', { topic: 'X' }), suspended: true }], T0);
    expect(g!.recall).toBeCloseTo(0.5, 2);
    expect(topicGroups([{ ...known, suspended: true }], T0)[0]!.recall).toBeNull();
  });

  it('keeps the spelling already in use', () => {
    const known = knownTopics([{ topic: 'Heuristiken' }, { topic: 'heuristiken' }, {}, { topic: 'Framing' }]);
    expect(known).toEqual(['Heuristiken', 'Framing']);
    expect(sameTopic(' HEURISTIKEN', known)).toBe('Heuristiken');
    expect(sameTopic('Neu', known)).toBe('Neu');
    expect(sameTopic('Heuristik', known)).toBe('Heuristiken');
    expect(sameTopic('Framing Effekt', ['Framing-Effekte'])).toBe('Framing-Effekte');
    expect(sameTopic('Normen', ['Norm', 'Normalform'])).toBe('Norm');
    expect(sameTopic('Framing-Effekte', known)).toBe('Framing-Effekte');
    // Two that fit: better a new one than the wrong one.
    expect(sameTopic('Effekts', ['Effekt', 'Effekte'])).toBe('Effekts');
    expect(sameTopic('  ', known)).toBeUndefined();
  });

  const id = (n: number) => `${n}`.repeat(8) + '-0000';
  it('sorts an answer: each card once, unknown ids ignored, left out cards counted', () => {
    const cards = [1, 2, 3, 4].map((n) => ({ id: id(n) }));
    const s = (n: number) => shortId(id(n));
    expect(
      planTopics(
        [
          { topic: 'A', cards: [s(1), s(2), 'gibtsnicht'] },
          { topic: 'B', cards: [s(2)] },
          { topic: 'a', cards: [s(3)] },
        ],
        cards,
      ),
    ).toEqual({ topics: [{ name: 'A', ids: [id(1), id(2), id(3)] }], missing: 1 });
  });

  it('the prompt names pictures, not their files', () => {
    const p = topicsPrompt('Bio', [{ id: id(1), front: 'Was zeigt ![](<herz.png>)?', back: 'Herz', topic: 'Zelle · Aufbau' }]);
    expect(p).toContain('Was zeigt [Bild]?');
    expect(p).not.toContain('herz.png');
    expect(p).toContain('Zelle, Aufbau');
  });

  it('asks for a handful of topics, however many cards there are', () => {
    expect([10, 100, 150, 271, 900].map(enoughTopics)).toEqual([4, 4, 6, 10, 10]);
    const cards = Array.from({ length: 271 }, (_, i) => ({ id: `${String(i).padStart(8, '0')}-x`, front: 'F', back: 'B' }));
    expect(topicsPrompt('Bio', cards)).toContain('5 bis 10 Themen für alle 271 Karten');
  });

  it('points to tidying up only when the topics are many and small', () => {
    const groups = (n: number, size: number) => Array.from({ length: n }, (_, i) => ({ key: `t${i}`, cards: Array(size).fill(0) }));
    expect(tooManyTopics(groups(40, 5))).toBe(true);
    expect(tooManyTopics([...groups(40, 5), { key: '', cards: Array(500).fill(0) }])).toBe(true);
    expect(tooManyTopics(groups(15, 5))).toBe(false);
    expect(tooManyTopics(groups(20, 12))).toBe(false);
  });
});
