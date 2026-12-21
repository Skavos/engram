import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { examUnasked } from '../../ui/components/ExamRow';
import { exportBackup, restoreBackup } from '../backup';
import { db } from '../db';
import { createDeck, updateDeck } from '../repo';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

it('asks for the exam once per deck: any answer counts, also „not yet“ and „none“', async () => {
  // Imported decks have no answer yet; the form for a new deck already asked.
  expect(examUnasked({ id: 'a', name: 'Anki', kind: 'theorie' })).toBe(true);
  const deck = await createDeck('Bio', 'theorie');
  expect(examUnasked(deck)).toBe(false);
  await updateDeck(deck.id, { examDate: '2027-02-01', examStatus: undefined });
  expect(examUnasked((await db.decks.get(deck.id))!)).toBe(false);
  await updateDeck(deck.id, { examDate: undefined, examStatus: 'none' });
  await restoreBackup(await exportBackup());
  expect(await db.decks.get(deck.id)).toEqual({ id: deck.id, name: 'Bio', kind: 'theorie', examStatus: 'none', tone: 'orange' });
});
