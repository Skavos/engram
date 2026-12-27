import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rating } from '../../core/scheduler';
import type { Why } from '../../core/why';
import type { TimeAdvice } from '../plan';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

let advice: { minutes: number } | null = null;
let asked = 0;
let why: Partial<Why> = {};
vi.mock('../plan', async (original) => ({ ...(await original<object>()), timeAdvice: () => (asked++, Promise.resolve(advice as TimeAdvice | null)) }));
vi.mock('../../db/repo', async (original) => ({ ...(await original<object>()), whyOf: () => Promise.resolve({ verdict: 'fine', tough: [], ...why }) }));

const { db } = await import('../../db/db');
const { createCard, createDeck, getSettings, recordReview, updateSettings } = await import('../../db/repo');
const { loadDashboard } = await vi.importActual<typeof import('../plan')>('../plan');
const { answerTip, lookAhead, lookAtTomorrow, openTip } = await import('../tip');
const { comingMinutes, settleMinutes } = await import('../amount');

const at = (day: number, h = 18) => new Date(2027, 0, day, h);
const hard: Partial<Why> = { verdict: 'cards', tough: [{ id: 'a', missed: 4 }, { id: 'b', missed: 3 }] };
let decks: Array<{ id: string }>;

beforeEach(async () => {
  store.clear();
  [advice, why, asked] = [null, {}, 0];
  await Promise.all(db.tables.map((t) => t.clear()));
  await updateSettings({ dailyMinutes: 20 });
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

describe('so viel wie nötig', () => {
  const minutes = async () => (await getSettings()).dailyMinutes;
  it('holds from the next day on, is worked out once a day and never changes a day that has begun', async () => {
    advice = { minutes: 30 };
    await lookAhead(at(5, 8));
    await loadDashboard(at(5, 9));
    expect(await minutes()).toBe(20);
    expect(comingMinutes(await getSettings(), at(5, 9))).toBe(30);
    await lookAhead(at(5, 20));
    expect(asked).toBe(1);

    const card = await createCard({ deckId: decks[0]!.id, front: 'f', back: 'b', weight: 1 }, at(1));
    await recordReview(card.id, Rating.Good, 's', 5000, at(6, 7));
    await settleMinutes(at(6, 8));
    expect(await minutes()).toBe(20);
    await db.reviewLogs.clear();
    await loadDashboard(at(6, 8));
    expect(await minutes()).toBe(30);
  });
  it('whoever starts at once still hears the right minutes for tomorrow at the end', async () => {
    advice = { minutes: 30 };
    // Two pages ask at the same time: worked out once.
    await Promise.all([lookAtTomorrow(at(5, 9)), lookAhead(at(5, 9))]);
    expect(asked).toBe(1);
    expect(comingMinutes(await getSettings(), at(5, 9))).toBe(30);
    await loadDashboard(at(6, 8));
    expect(await minutes()).toBe(30);
  });
  it('minutes chosen by hand stay', async () => {
    await updateSettings({ autoMinutes: false });
    advice = { minutes: 30 };
    await lookAhead(at(5, 8));
    expect(asked).toBe(0);
    await loadDashboard(at(6, 8));
    expect(await minutes()).toBe(20);
    // … also if they were worked out before.
    await updateSettings({ autoMinutes: true });
    await lookAhead(at(6, 9));
    await updateSettings({ autoMinutes: false });
    await loadDashboard(at(7, 8));
    expect(await minutes()).toBe(20);
  });
  it('without an exam ahead or after a longer break the minutes stay as they were', async () => {
    await lookAhead(at(5, 8));
    await loadDashboard(at(6, 8));
    expect(await minutes()).toBe(20);
    advice = { minutes: 35 };
    await lookAhead(at(6, 9));
    await loadDashboard(at(12, 8));
    expect(await minutes()).toBe(20);
  });
});
