import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { exportBackup, restoreBackup } from '../backup';
import { db } from '../db';
import { createDeck, ensureTones, updateDeck } from '../repo';

beforeEach(() => db.decks.clear());

it('gives existing decks a colour once and never changes one', async () => {
  await db.decks.bulkAdd([
    { id: 'a', name: 'A', kind: 'theorie' },
    { id: 'b', name: 'B', kind: 'theorie', tone: 'orange' },
    { id: 'c', name: 'C', kind: 'mint' },
  ]);
  await ensureTones();
  const first = (await db.decks.toArray()).map((d) => d.tone);
  expect(first).toEqual(['sky', 'orange', 'lime']);
  await ensureTones();
  expect((await db.decks.toArray()).map((d) => d.tone)).toEqual(first);
});

it('keeps a chosen colour through a backup', async () => {
  const d = await createDeck('Bio', 'theorie');
  await updateDeck(d.id, { tone: 'lilac' });
  const text = await exportBackup();
  await db.decks.clear();
  expect((await restoreBackup(text)).ok).toBe(true);
  expect((await db.decks.get(d.id))?.tone).toBe('lilac');
});
