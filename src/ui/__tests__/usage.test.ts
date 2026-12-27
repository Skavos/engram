import { beforeEach, expect, it, vi } from 'vitest';
import { noteScreen, noteSlip, noteStart, noteUse, plainError, readUsage } from '../usage';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal('location', { hash: '#/deck/1234' });
});
const day = (d: number, h = 12) => new Date(2027, 0, d, h);

it('counts what is used, from the first time on', () => {
  noteUse('extra', day(4));
  noteUse('extra', day(6));
  noteScreen({ name: 'why', deckId: 'd' });
  noteScreen({ name: 'home' });
  expect(readUsage(day(9))).toMatchObject({ since: '2027-01-04', counts: { extra: 2, why: 1 }, last: { extra: '2027-01-06' } });
});

it('remembers errors with their screen, the same one once a day, and only the latest', () => {
  noteSlip(new TypeError('x is not a function'), day(4));
  noteSlip(new TypeError('x is not a function'), day(4, 20));
  noteSlip('ResizeObserver loop limit exceeded', day(4));
  expect(readUsage().slips).toEqual([{ day: '2027-01-04', at: 'deck', text: 'TypeError: x is not a function', n: 2 }]);
  for (let i = 0; i < 30; i++) noteSlip(`Fehler ${i}`, day(5));
  expect(readUsage().slips).toHaveLength(20);
  expect(readUsage().slips.at(-1)!.text).toBe('Fehler 29');
});

it('never keeps what an error message quotes: that could be a card', () => {
  expect(plainError(new Error('Unexpected token "Was ist Enkodierung?" in JSON'))).toBe('Error: Unexpected token Text in JSON');
  expect(plainError(new Error("KaTeX parse error: Expected 'EOF', got '}' at position 5: x^2}"))).not.toContain('x^2');
  expect(plainError(new Error('Bad thing at position 5: Die Formel von Bayes'))).toBe('Error: Bad thing at position 5');
  expect(plainError('GET https://example.org/a?key=geheim failed')).not.toContain('geheim');
  expect(plainError({ front: 'Frage' })).toBe('Unbekannter Fehler');
  expect(plainError('a'.repeat(500))).toHaveLength(140);
});

it('counting never gets in the way', () => {
  store.set('engram.usage', '{broken');
  expect(readUsage(day(4)).counts).toEqual({});
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
  expect(() => (noteUse('undo'), noteSlip('x'), noteStart(300))).not.toThrow();
});
