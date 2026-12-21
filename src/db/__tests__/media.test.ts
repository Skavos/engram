import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from '../db';
import { pruneMedia, saveMedia } from '../media';
import { createCard, createDeck, createSiblings, deleteCard } from '../repo';

const row = (name: string) => ({ name, type: 'image/png', bytes: new Uint8Array([1]) });

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

it('removes only pictures that no card shows any more', async () => {
  const deck = await createDeck('Bio', 'theorie');
  await saveMedia(['a b.png', 'ü.png', 'c.png', 'd.png', 'weg.png'].map(row));
  const a = await createCard({ deckId: deck.id, front: 'F ![](<a b.png>)', back: '![](<ü.png>)', explanation: '![](<c.png>)', weight: 1 });
  await createCard({ deckId: deck.id, front: 'F', back: 'A ![](d.png)', weight: 1 });
  expect(await pruneMedia()).toBe(1);
  expect((await db.media.toCollection().primaryKeys()).sort()).toEqual(['a b.png', 'c.png', 'd.png', 'ü.png']);
  await deleteCard(a.id);
  expect(await pruneMedia()).toBe(3);
  expect(await db.media.toCollection().primaryKeys()).toEqual(['d.png']);
});

it('cards made from one sentence share a note id, single ones need none', async () => {
  const deck = await createDeck('Bio', 'theorie');
  const common = { deckId: deck.id, weight: 2 as const };
  const [x, y] = await createSiblings(common, [{ front: 'a **[…]**', back: 'b' }, { front: '**[…]** b', back: 'a' }]);
  expect(x!.noteId).toBeTruthy();
  expect(y!.noteId).toBe(x!.noteId);
  expect((await createSiblings(common, [{ front: 'x', back: 'y' }]))[0]!.noteId).toBeUndefined();
});
