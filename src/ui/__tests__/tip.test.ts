import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Why } from '../../core/why';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

let why: Partial<Why> = {};
vi.mock('../../db/repo', async (original) => ({ ...(await original<object>()), whyOf: () => Promise.resolve({ verdict: 'fine', tough: [], ...why }) }));

const { db } = await import('../../db/db');
const { createDeck } = await import('../../db/repo');
const { answerTip, lookAhead, openTip } = await import('../tip');

const at = (day: number, h = 18) => new Date(2027, 0, day, h);
const hard: Partial<Why> = { verdict: 'cards', tough: [{ id: 'a', missed: 4 }, { id: 'b', missed: 3 }] };
let decks: Array<{ id: string }>;

beforeEach(async () => {
  store.clear();
  why = {};
  await Promise.all(db.tables.map((t) => t.clear()));
  decks = [await createDeck('Biologie', 'theorie')];
});

describe('the one recommendation on the start page', () => {
  it('nothing to say: nothing is shown', async () => {
    await lookAhead(at(5));
    expect(openTip(decks, at(5))).toBeNull();
  });
  it('names cards that do not stick until the next day, and is quiet for two weeks once answered', async () => {
    why = hard;
    await lookAhead(at(5));
    expect(openTip(decks, at(5))).toEqual({ deckId: decks[0]!.id, count: 2 });
    expect(openTip(decks, at(6))).not.toBeNull();
    expect(openTip(decks, at(7))).toBeNull();
    expect(openTip([], at(5))).toBeNull();
    answerTip(at(5));
    await lookAhead(at(18));
    expect(openTip(decks, at(18))).toBeNull();
    await lookAhead(at(19));
    expect(openTip(decks, at(19))).not.toBeNull();
  });
  it('does not come in the last days before an exam', async () => {
    why = hard;
    await createDeck('Chemie', 'theorie', '2027-01-06');
    await lookAhead(at(5));
    expect(openTip(decks, at(5))).toBeNull();
  });
});
