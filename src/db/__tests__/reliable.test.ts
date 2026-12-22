import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eligibleCards } from '../../core/queue';
import { isDue, newFsrsCard, rate, Rating, State } from '../../core/scheduler';
import type { Card } from '../../core/types';
import { nextGoalBlock, loadDashboard } from '../../ui/plan';
import { exportBackup, restoreBackup } from '../backup';
import { db } from '../db';
import { createCard, createDeck, deleteDeck, getSettings, recordReview, updateCard, updateSettings } from '../repo';

/** What the learner relies on: nothing is missed, nothing is lost. */

const at = (day: number, h: number, min = 0) => new Date(2027, 0, day, h, min);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

/** In review since the evening of 4 January, next one a day later. */
function eveningCard() {
  let c = newFsrsCard(at(4, 21));
  while (c.state !== State.Review || c.scheduled_days !== 1) c = rate(c, c.state === State.Review ? Rating.Again : Rating.Good, at(4, 21)).card;
  return c;
}

describe('due days', () => {
  it('a card learned in the evening is there the next morning, but not in the same night', () => {
    const c = eveningCard();
    expect(c.due.getTime()).toBeGreaterThanOrEqual(at(5, 21).getTime());
    expect(isDue(c, at(5, 3, 59))).toBe(false);
    expect(isDue(c, at(5, 7))).toBe(true);
  });

  it('steps of minutes keep their time', () => {
    const c = rate(newFsrsCard(at(4, 9)), Rating.Good, at(4, 9)).card;
    expect(c.state).toBe(State.Learning);
    expect(isDue(c, at(4, 9, 5))).toBe(false);
    expect(isDue(c, at(4, 9, 10))).toBe(true);
  });

  it('the start page offers it in the morning', async () => {
    const deck = await createDeck('Bio', 'theorie');
    const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 }, at(1, 9));
    await db.cards.update(card.id, { fsrs: eveningCard() });
    expect((await loadDashboard(at(5, 7))).options.map((o) => [o.kind, o.count])).toEqual([['goal', 1]]);
    expect((await nextGoalBlock(deck.id, at(5, 7)))?.count).toBe(1);
  });
});

it('a clock that was ahead does not block a card', () => {
  const c = { ...eveningCard(), last_review: at(20, 12) };
  const next = rate(c, Rating.Good, at(6, 12)).card;
  expect(next.last_review).toEqual(at(6, 12));
  expect(next.due.getTime()).toBeGreaterThan(at(6, 12).getTime());
});

it('two settings changed at the same time are both kept', async () => {
  await Promise.all([updateSettings({ fsrsWeights: [1] }), updateSettings({ dailyMinutes: 30 }), updateSettings({ studyCue: 'x' })]);
  expect(await getSettings()).toMatchObject({ fsrsWeights: [1], dailyMinutes: 30, studyCue: 'x' });
});

it('a card moved to another deck keeps its history when the old deck goes', async () => {
  const [a, b] = [await createDeck('A', 'theorie'), await createDeck('B', 'theorie')];
  const input = { deckId: a.id, front: 'f', back: 'b', weight: 1 as const };
  const [moved, stays] = [await createCard(input), await createCard({ ...input, front: 'g' })];
  for (const c of [moved, stays]) await recordReview(c.id, Rating.Good, 's', 1000);
  await updateCard(moved.id, { ...input, deckId: b.id });
  await deleteDeck(a.id);
  expect((await db.cards.toArray()).map((c) => c.id)).toEqual([moved.id]);
  expect((await db.reviewLogs.toArray()).map((l) => [l.cardId, l.deckId])).toEqual([[moved.id, b.id]]);
});

describe('backup', () => {
  it('is asked for after a week', async () => {
    const deck = await createDeck('Bio', 'theorie');
    await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 }, at(1, 9));
    expect((await loadDashboard(at(7, 9))).backupHint).toBe(null);
    expect((await loadDashboard(at(8, 7))).backupHint).toBe('never');
    await updateSettings({ lastBackupAt: at(8, 20) });
    expect((await loadDashboard(at(14, 21))).backupHint).toBe(null);
    expect((await loadDashboard(at(15, 7))).backupHint).toBe('old');
  });

  it('brings everything back: every table, every field', async () => {
    const deck = { ...(await createDeck('Bio', 'mint', '2027-02-01')), tone: 'lime' as const };
    await db.decks.put(deck);
    const full: Required<Card> = {
      id: 'c', deckId: deck.id, front: 'f ![](x.png)', back: 'b', explanation: 'e', source: { doc: 'd', page: 3 }, topic: 't', cardType: 'steps',
      steps: ['1', '2'], weight: 3, fsrs: eveningCard(), suspended: false, createdAt: at(1, 9), lapseBaseline: 2, noteId: 'n', ankiKey: 'k#1', ankiHash: 'h',
    };
    await db.cards.add(full);
    await recordReview('c', Rating.Good, 's', 1000, at(5, 9));
    await db.drafts.add({ id: 'd', deckId: deck.id, front: 'n', back: 'm', source: { doc: 'd' }, topic: 't', cardType: 'method', steps: undefined, revises: 'c', split: true, keeps: 'c', weight: 2, why: 'w', importedAt: at(5, 9) });
    await db.media.add({ name: 'x.png', type: 'image/png', bytes: new Uint8Array([0, 200, 255]) });
    await updateSettings({ dailyMinutes: 25, fineGrades: true, studyCue: 'Bahn', studyCueAsked: true, geminiApiKey: 'secret' });
    const all = async () => {
      const [decks, cards, logs, drafts, media] = await Promise.all([db.decks.toArray(), db.cards.toArray(), db.reviewLogs.toArray(), db.drafts.toArray(), db.media.toArray()]);
      const { lastBackupAt: _, geminiApiKey: _key, geminiModel: _model, ...settings } = await getSettings();
      return JSON.parse(JSON.stringify({ decks, cards, logs: logs.map(({ id: _id, ...l }) => l), drafts, media: media.map((m) => [m.name, m.type, [...m.bytes]]), settings })) as unknown;
    };
    const before = await all();
    const json = await exportBackup();
    expect(json).not.toContain('secret');
    await Promise.all(db.tables.map((t) => t.clear()));
    expect(await restoreBackup(json)).toEqual({ ok: true, cards: 1, decks: 1 });
    expect(await all()).toEqual(before);
    expect(eligibleCards(await db.cards.toArray(), at(30, 9))).toHaveLength(1); // dates are dates again
  });

  it('is not handed out if it could not be read back', async () => {
    const deck = await createDeck('Bio', 'theorie');
    const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 });
    await db.cards.update(card.id, { 'fsrs.stability': NaN });
    await expect(exportBackup()).rejects.toThrow('stability');
  });
});
