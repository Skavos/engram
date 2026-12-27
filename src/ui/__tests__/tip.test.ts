import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Why } from '../../core/why';
import type { TimeAdvice } from '../plan';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

let advice: TimeAdvice | null = null;
let why: Partial<Why> = {};
vi.mock('../plan', async (original) => ({ ...(await original<object>()), timeAdvice: () => Promise.resolve(advice) }));
vi.mock('../../db/repo', async (original) => ({ ...(await original<object>()), whyOf: () => Promise.resolve({ verdict: 'fine', tough: [], ...why }) }));

const { db } = await import('../../db/db');
const { createDeck, updateSettings } = await import('../../db/repo');
const { answerTip, findTip, openTip } = await import('../tip');

const at = (day: number, h = 18) => new Date(2027, 0, day, h);
const more: TimeAdvice = { minutes: 30, enough: true, byDeck: {}, recall: 0.86, now: 0.8, usual: 19 };
const hard: Partial<Why> = { verdict: 'cards', tough: [{ id: 'a', missed: 4 }, { id: 'b', missed: 3 }] };
let page: { decks: Array<{ id: string }>; dailyMinutes: number };

beforeEach(async () => {
  store.clear();
  [advice, why] = [null, {}];
  await Promise.all(db.tables.map((t) => t.clear()));
  await updateSettings({ dailyMinutes: 20 });
  page = { decks: [await createDeck('Biologie', 'theorie')], dailyMinutes: 20 };
});

describe('the one recommendation on the start page', () => {
  it('nothing to say: nothing is shown', async () => {
    await findTip(at(5));
    expect(openTip(page, at(5))).toBeNull();
  });
  it('recommends more minutes until the next day, and only while they are still what was chosen', async () => {
    advice = more;
    await findTip(at(5));
    expect(openTip(page, at(5))).toEqual({ kind: 'time', from: 20, minutes: 30, more: 6 });
    expect(openTip(page, at(6))).not.toBeNull();
    expect(openTip(page, at(7))).toBeNull();
    expect(openTip({ ...page, dailyMinutes: 25 }, at(5))).toBeNull();
  });
  it('is silent if it brings little, if less would do or if the chosen minutes are not reached', async () => {
    for (const a of [{ recall: 0.82 }, { minutes: 15, recall: 0.79 }, { usual: 12 }, { usual: null }]) {
      store.clear();
      advice = { ...more, ...a };
      await findTip(at(5));
      expect(openTip(page, at(5))).toBeNull();
    }
  });
  it('once answered it is quiet for two weeks; then the other reason has its turn', async () => {
    [advice, why] = [more, hard];
    await findTip(at(5));
    expect(openTip(page, at(5))?.kind).toBe('time');
    answerTip('time', at(5));
    expect(openTip(page, at(5))).toBeNull();
    await findTip(at(18));
    expect(openTip(page, at(18))).toBeNull();
    await findTip(at(19));
    expect(openTip(page, at(19))).toEqual({ kind: 'cards', deckId: page.decks[0]!.id, count: 2 });
    expect(openTip({ ...page, decks: [] }, at(19))).toBeNull();
  });
  it('does not come in the last days before an exam', async () => {
    advice = more;
    await createDeck('Chemie', 'theorie', '2027-01-06');
    await findTip(at(5));
    expect(openTip(page, at(5))).toBeNull();
  });
});
