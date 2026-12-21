import { describe, expect, it } from 'vitest';
import { buildDayQueue, buildExtraRound } from '../queue';
import { noteKey, SIBLING_GAP, siblingsLast, spaceSiblings } from '../siblings';
import { newCard } from './helpers';
import { addMs } from '../time';
import type { SchedCard } from '../types';

const c = (id: string, noteId?: string) => ({ id, noteId });

describe('Geschwisterkarten (gleicher Satz, gleiches Bild)', () => {
  it('knows siblings by own note id or by the Anki note', () => {
    expect(noteKey({ id: 'x', noteId: 'n' })).toBe('n');
    expect(noteKey({ id: 'x', ankiKey: 'a#b#2' })).toBe('a#b');
    expect(noteKey({ id: 'x' })).toBe('x');
  });

  it('takes one card per note first', () => {
    expect(siblingsLast([c('a1', 'a'), c('a2', 'a'), c('b'), c('a3', 'a')]).map((x) => x.id)).toEqual(['a1', 'b', 'a2', 'a3']);
  });

  it('keeps siblings apart where possible and loses no card', () => {
    const q = [c('a1', 'a'), c('a2', 'a'), ...Array.from({ length: 8 }, (_, i) => c(`x${i}`)), c('a3', 'a')];
    const out = spaceSiblings(q).map((x) => x.id);
    expect(out.slice().sort()).toEqual(q.map((x) => x.id).sort());
    expect(out.indexOf('a2') - out.indexOf('a1')).toBeGreaterThan(SIBLING_GAP);
    expect(spaceSiblings([c('a1', 'a'), c('a2', 'a'), c('b1', 'b'), c('b2', 'b')]).map((x) => x.id)).toEqual(['a1', 'b1', 'a2', 'b2']);
  });

  it('a session does not show siblings of the same topic back to back', () => {
    const t0 = new Date(Date.UTC(2026, 11, 21, 10));
    const cards: SchedCard[] = Array.from({ length: 30 }, (_, i) => ({
      ...newCard(`n${i}`, { weight: 1, createdAt: addMs(t0, i) }),
      topic: 'Wurzeln',
      noteId: `note${Math.floor(i / 3)}`,
    }));
    const day = buildDayQueue({ cards, now: addMs(t0, 1000), exam: null, reentry: false, limit: 10, newAllowed: 30, dailyTarget: 40 }).cards;
    const extra = buildExtraRound({ cards, now: addMs(t0, 1000), exam: null, doneToday: new Set() });
    for (const q of [day, extra]) expect(new Set(q.map(noteKey)).size).toBe(10);
  });
});
