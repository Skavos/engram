import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { Rating } from 'ts-fsrs';
import { shortId } from '../../core/improve';
import { learningBalance } from '../../core/metrics';
import { toRevlogCsv } from '../../core/optimize';
import { addDays } from '../../core/time';
import { db } from '../../db/db';
import { parseImport } from '../../db/importSchema';
import { acceptRevision, addDrafts, createCard, createDeck, recordPractice, recordReview, updateDeck } from '../../db/repo';
import { addChecked } from '../checked';
import { deckRound, loadDashboard, loadDayContext, nextCheckedRound, sessionQueue } from '../plan';

const now = new Date(2027, 0, 20, 10);
const learnedAt = new Date(2027, 0, 5, 10);

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  await Promise.all(db.tables.map((t) => t.clear()));
});

/** Three due cards; today a model suggested a new wording for A and B. */
async function setUp() {
  const deck = await createDeck('Biologie', 'theorie');
  const ids: string[] = [];
  for (const front of ['A', 'B', 'C']) {
    const { id } = await createCard({ deckId: deck.id, front, back: 'x', weight: 1 });
    await recordReview(id, Rating.Good, 's', 1000, learnedAt);
    await recordReview(id, Rating.Good, 's', 1000, addDays(learnedAt, 2));
    ids.push(id);
  }
  const r = parseImport(JSON.stringify(ids.slice(0, 2).map((id) => ({ id: shortId(id), front: 'neu', back: 'x' }))));
  if (!r.ok) throw new Error('parse');
  await addDrafts(deck.id, r.cards, now);
  return { deck, a: ids[0]!, b: ids[1]!, c: ids[2]! };
}
const drafts = () => db.drafts.orderBy('importedAt').toArray();
async function round(kind: 'goal' | 'extra' | 'all' | 'fresh', at = now) {
  const ctx = await loadDayContext(at);
  return sessionQueue(ctx, ctx.decks[0]!, kind).cards.map((c) => c.id).sort();
}

it('unchecked cards sit out every round today and are back tomorrow in the old wording', async () => {
  const { a, b, c } = await setUp();
  for (const kind of ['goal', 'extra', 'all'] as const) expect(await round(kind)).toEqual([c]);
  expect(await deckRound((await loadDayContext(now)).decks[0]!.id, now)).toMatchObject({ round: { count: 1 }, resting: 2 });
  expect(await round('goal', addDays(now, 1))).toEqual([a, b, c].sort());
});

it('right before the exam nothing rests', async () => {
  const { deck, a, b, c } = await setUp();
  await updateDeck(deck.id, { examDate: '2027-01-21' });
  expect(await round('goal')).toEqual([a, b, c].sort());
});

it('the round holds exactly the checked cards, and other rounds leave them alone', async () => {
  const { a, c } = await setUp();
  await acceptRevision((await drafts())[0]!);
  addChecked({ id: a, revised: true }, now);
  expect(await round('fresh')).toEqual([a]);
  expect(await nextCheckedRound(now)).toMatchObject({ count: 1, total: 1 });
  expect(await round('goal')).toEqual([c]);
  expect(await nextCheckedRound(addDays(now, 1))).toBeNull();
});

it('a pile that rests the whole deck is not „Heute geschafft“', async () => {
  const { c } = await setUp();
  await db.cards.delete(c);
  expect(await loadDashboard(now)).toMatchObject({ options: [], goalReached: false, pendingDrafts: 2, checked: null });
});

it('practice leaves the schedule alone, counts as learning time, but not as recall', async () => {
  const { a } = await setUp();
  const before = await db.cards.get(a);
  const logs = await db.reviewLogs.toArray();
  await recordPractice(a, 'p', 4000, now);
  expect(await db.cards.get(a)).toEqual(before);
  const ctx = await loadDayContext(now);
  expect(ctx.activeMsToday).toBe(4000);
  const all = await db.reviewLogs.toArray();
  expect(all).toHaveLength(logs.length + 1);
  expect(toRevlogCsv(all)).toBe(toRevlogCsv(logs));
  const many = Array.from({ length: 40 }, () => all.at(-1)!);
  expect(learningBalance(many, [], now, 8)).toMatchObject({ recall: null });
});
