import { describe, expect, it } from 'vitest';
import { clozeCards, clozeTokens, keepPicked } from '../cloze';
import { imageRef, joinPictures, splitPictures } from '../pictures';

const pick = (text: string, ...words: string[]) =>
  new Set(clozeTokens(text).flatMap((t, i) => (words.includes(t.core) ? [i] : [])));

describe('Lückentext selbst anlegen', () => {
  it('makes one card per gap, the other gaps stay readable, punctuation stays', () => {
    const t = 'Lernen heißt Erkennen, Erleben und (gezieltes) Handeln.';
    expect(clozeCards(t, pick(t, 'Erkennen', 'Erleben', 'Handeln'))).toEqual([
      { front: 'Lernen heißt **[…]**, Erleben und (gezieltes) Handeln.', back: 'Erkennen' },
      { front: 'Lernen heißt Erkennen, **[…]** und (gezieltes) Handeln.', back: 'Erleben' },
      { front: 'Lernen heißt Erkennen, Erleben und (gezieltes) **[…]**.', back: 'Handeln' },
    ]);
  });

  it('joins neighbouring words, not across lines or commas', () => {
    const t = 'Das autonome Nervensystem\nSympathikus wirkt aktivierend';
    expect(clozeCards(t, pick(t, 'autonome', 'Nervensystem', 'Sympathikus')).map((c) => c.back)).toEqual(['autonome Nervensystem', 'Sympathikus']);
  });

  it('treats formulas and brackets as part of a word and drops bold markers', () => {
    const t = 'Es gilt $a + b = c$, also f(x) = **drei**.';
    expect(clozeCards(t, pick(t, '$a + b = c$', 'f(x)', 'drei')).map((c) => c.back)).toEqual(['$a + b = c$', 'f(x)', 'drei']);
    expect(clozeCards(t, pick(t, 'drei'))[0]!.front).toBe('Es gilt $a + b = c$, also f(x) = **[…]**.');
  });

  it('keeps the gaps while the sentence is edited', () => {
    const a = 'Die Amygdala verarbeitet Angst';
    const b = 'Die Amygdala verarbeitet vor allem Angst';
    expect(keepPicked(a, b, pick(a, 'Amygdala', 'Angst'))).toEqual(pick(b, 'Amygdala', 'Angst'));
    expect(keepPicked(a, 'Die Amygdal verarbeitet Angst', pick(a, 'Amygdala'))).toEqual(new Set([1]));
    expect(keepPicked(a, '', pick(a, 'Angst')).size).toBe(0);
  });
});

describe('Bilder im Kartentext', () => {
  it('separates pictures at the end and puts them back', () => {
    const md = `Was ist das?\n\n${imageRef('a b.webp')}\n\n${imageRef('c.png')}`;
    expect(splitPictures(md)).toEqual({ text: 'Was ist das?', pictures: ['a b.webp', 'c.png'] });
    expect(joinPictures('Was ist das?', ['a b.webp', 'c.png'])).toBe(md);
    expect(joinPictures('', ['x.png'])).toBe('![](<x.png>)');
    const inline = `Oben ${imageRef('a.png')} unten`;
    expect(splitPictures(inline)).toEqual({ text: inline, pictures: [] });
  });
});
