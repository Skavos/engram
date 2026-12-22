import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { shortId } from '../../core/improve';
import { db } from '../db';
import type { ImportCard } from '../importSchema';
import { acceptDraft, acceptRevision, addDrafts, createCard, createDeck, deleteDoubles, discardDraft, dropDoubleDrafts, recordReview, undoDecision } from '../repo';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
const answer: ImportCard[] = [
  { front: 'Was ist ein Nudge?', back: 'Ein Stups' },
  { front: 'Was ist ein Default?', back: 'Voreinstellung' },
];
const drafts = () => db.drafts.orderBy('importedAt').toArray();

it('pasting the same answer twice adds nothing, before and after checking', async () => {
  const deck = await createDeck('Nudges', 'theorie');
  expect(await addDrafts(deck.id, answer)).toEqual({ added: 2, known: 0 });
  await addDrafts(deck.id, answer);
  expect((await drafts()).map((d) => d.front)).toEqual(answer.map((c) => c.front));
  await acceptDraft((await drafts())[0]!, 1);
  expect(await addDrafts(deck.id, [{ front: ' was ist ein  nudge?', back: 'Ein Stups' }, answer[1]!])).toEqual({ added: 1, known: 1 });
  expect((await drafts()).map((d) => d.front)).toEqual(['Was ist ein Default?']);
});

it('pasted into the wrong deck first: the deck chosen last gets the cards', async () => {
  const wrong = await createDeck('Statistik', 'mint');
  const right = await createDeck('Nudges', 'theorie');
  await addDrafts(wrong.id, answer);
  await addDrafts(right.id, answer);
  expect((await drafts()).map((d) => d.deckId)).toEqual([right.id, right.id]);
});

it('a split card pasted again does not split twice', async () => {
  const deck = await createDeck('Nudges', 'theorie');
  const { id } = await createCard({ deckId: deck.id, front: 'Alles', back: 'A und B', weight: 1 });
  const parts = [{ id: shortId(id), front: 'A?', back: 'A' }, { id: shortId(id), front: 'B?', back: 'B' }];
  await addDrafts(deck.id, parts);
  for (const d of await drafts()) await acceptRevision(d);
  expect(await addDrafts(deck.id, parts)).toEqual({ added: 0, known: 2 });
});

it('cleans up what is double already and keeps the learned card', async () => {
  const deck = await createDeck('Nudges', 'theorie');
  const other = await createDeck('Statistik', 'mint');
  const input = { deckId: deck.id, front: 'Frage', back: 'Antwort', weight: 1 as const };
  await createCard(input);
  const learned = await createCard(input);
  await recordReview(learned.id, Rating.Good, 's', 1000);
  await createCard({ ...input, deckId: other.id });
  await createCard({ ...input, back: 'andere' });
  const d = { deckId: deck.id, front: 'Neu', back: 'x' };
  await db.drafts.bulkAdd([
    { ...d, id: '1', importedAt: new Date(1) },
    { ...d, id: '2', importedAt: new Date(2) },
    { ...d, id: '3', front: 'Frage', back: 'Antwort', importedAt: new Date(3) },
  ]);
  await dropDoubleDrafts();
  expect((await drafts()).map((x) => x.id)).toEqual(['1']);
  await deleteDoubles(deck.id);
  const left = await db.cards.toArray();
  expect(left).toHaveLength(3);
  expect(left.some((c) => c.id === learned.id)).toBe(true);
});

it('a quick double tap accepts a card only once', async () => {
  const deck = await createDeck('Nudges', 'theorie');
  await addDrafts(deck.id, answer);
  const [d] = await drafts();
  const both = await Promise.all([acceptDraft(d!, 1), acceptDraft(d!, 1)]);
  expect(both.filter(Boolean)).toHaveLength(1);
  expect(await db.cards.count()).toBe(1);
});

it('every decision can be undone: new, reworded, split and discarded', async () => {
  const deck = await createDeck('Nudges', 'theorie');
  const a = await createCard({ deckId: deck.id, front: 'Alt', back: 'x', weight: 2 });
  const b = await createCard({ deckId: deck.id, front: 'Alles', back: 'A und B', weight: 1 });
  await recordReview(a.id, Rating.Good, 's', 1000);
  await addDrafts(deck.id, [
    ...answer,
    { id: shortId(a.id), front: 'Neu', back: 'x' },
    { id: shortId(b.id), front: 'A?', back: 'A' },
    { id: shortId(b.id), front: 'B?', back: 'B' },
  ]);
  const state = async () => ({ cards: await db.cards.orderBy('id').toArray(), drafts: await drafts() });
  const before = await state();
  const history = [];
  for (const draft of before.drafts) {
    const old = draft.revises ? await db.cards.get(draft.revises) : undefined;
    if (draft.front === answer[1]!.front) {
      await discardDraft(draft.id);
      history.push({ draft });
    } else history.push({ draft, old, card: await (old ? acceptRevision(draft) : acceptDraft(draft, 1)) });
  }
  expect((await db.cards.get(b.id))!.suspended).toBe(true);
  for (const h of history.reverse()) await undoDecision(h);
  expect(await state()).toEqual(before);
});
