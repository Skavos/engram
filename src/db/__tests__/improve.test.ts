import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { shortId } from '../../core/improve';
import { db } from '../db';
import { parseImport } from '../importSchema';
import { acceptRevision, addDrafts, createCard, createDeck, discardDraft, discardSuggestions, openSuggestions, recordReview, setSuspended } from '../repo';
import { exportBackup, restoreBackup } from '../backup';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

async function setUp(answer: (short: string) => unknown[]) {
  const deck = await createDeck('Biologie', 'theorie');
  const { id } = await createCard({ deckId: deck.id, front: 'Alt', back: 'Alte Antwort', explanation: 'Eigener Satz', weight: 3 });
  const old = await recordReview(id, Rating.Good, 's', 1000);
  const r = parseImport(JSON.stringify(answer(shortId(id))));
  if (!r.ok) throw new Error('parse');
  await addDrafts(deck.id, r.cards);
  return { deck, old };
}
const drafts = () => db.drafts.orderBy('importedAt').toArray();

it('a reworded card keeps schedule, history, weight and own note – and changes only when accepted', async () => {
  const { old } = await setUp((id) => [{ id, front: 'Neu', back: 'Neue Antwort', why: 'kürzer' }]);
  expect(await db.cards.get(old.id)).toMatchObject({ front: 'Alt' });
  const [d] = await drafts();
  expect(d).toMatchObject({ revises: old.id, why: 'kürzer' });
  await acceptRevision(d!);
  expect(await db.cards.toArray()).toEqual([{ ...old, front: 'Neu', back: 'Neue Antwort', lapseBaseline: 0, freshSince: expect.any(Date) }]);
  expect(await db.reviewLogs.count()).toBe(1);
  expect(await db.drafts.count()).toBe(0);
});

it('parts of a split card start fresh, the old card is suspended with its history', async () => {
  const { old } = await setUp((id) => [
    { id, front: 'Teil A', back: 'A' },
    { id, front: 'Teil B', back: 'B' },
  ]);
  const [a, b] = await drafts();
  await discardDraft(a!.id);
  expect((await db.cards.get(old.id))!.suspended).toBe(false);
  const part = await acceptRevision(b!);
  expect(part).toMatchObject({ front: 'Teil B', weight: 3, noteId: old.id });
  expect(part!.fsrs.reps).toBe(0);
  expect((await db.cards.get(part!.id))!.noteId).toBe(old.id);
  expect(await db.cards.get(old.id)).toMatchObject({ front: 'Alt', suspended: true, fsrs: { reps: 1 } });
  expect(await db.reviewLogs.count()).toBe(1);
});

it('a newer answer replaces waiting suggestions, and suggestions survive a backup', async () => {
  const { deck, old } = await setUp((id) => [{ id, front: 'Neu 1', back: 'x' }]);
  const again = parseImport(JSON.stringify([{ id: shortId(old.id), front: 'Neu 2', back: 'x', why: 'g' }]));
  if (!again.ok) throw new Error('parse');
  await addDrafts(deck.id, again.cards);
  const json = await exportBackup();
  await Promise.all(db.tables.map((t) => t.clear()));
  await restoreBackup(json);
  expect(await drafts()).toMatchObject([{ front: 'Neu 2', revises: old.id, why: 'g' }]);
});

it('an empty answer is fine only when asked for', () => {
  expect(parseImport('[]').ok).toBe(false);
  expect(parseImport('Alles gut: []', { allowEmpty: true })).toEqual({ ok: true, cards: [] });
});

it('keeps the complete cards of an answer that breaks off, and reads the rest that starts in the middle', () => {
  const a = { id: 'x', front: 'Menge $\\{1, 2\\}$?', back: 'Mit "Klammern" } und {' };
  const b = { front: 'B', back: 'b' };
  const full = JSON.stringify([a, b]);
  const cut = parseImport('Gern:\n```json\n' + full.slice(0, -6));
  expect(cut).toEqual({ ok: true, cards: [a], cut: true });
  const rest = parseImport(`${JSON.stringify(b)}]\n\`\`\``);
  expect(rest).toEqual({ ok: true, cards: [b] });
  expect(parseImport(`[{"front": "kaputt" "back": "x"}, ${JSON.stringify(b)}]`).ok).toBe(false);
});

/** Decks Biologie (cards A, B, C) and Chemie (card D), each with waiting suggestions and one new card. */
async function manySuggestions() {
  const decks = [await createDeck('Biologie', 'theorie'), await createDeck('Chemie', 'theorie')];
  const add = async (deck: number, fronts: string[], answer: (ids: string[]) => unknown[]) => {
    const ids: string[] = [];
    for (const front of fronts) {
      const c = await createCard({ deckId: decks[deck]!.id, front, back: 'x', weight: 2 });
      await recordReview(c.id, Rating.Good, 's', 1000);
      ids.push(c.id);
    }
    const r = parseImport(JSON.stringify(answer(ids.map(shortId))));
    if (!r.ok) throw new Error('parse');
    await addDrafts(decks[deck]!.id, r.cards);
    return ids;
  };
  const bio = await add(0, ['A', 'B', 'C'], ([a, b, c]) => [
    { id: a, front: 'A neu', back: 'x' },
    { id: b, front: 'B1', back: '1' },
    { id: b, front: 'B2', back: '2' },
    { id: b, front: 'B3', back: '3' },
    { id: c, front: 'C1', back: '1' },
    { id: c, front: 'C2', back: '2' },
    { front: 'Ganz neu', back: 'y' },
  ]);
  const chem = await add(1, ['D'], ([d]) => [{ id: d, front: 'D neu', back: 'x' }, { front: 'Auch neu', back: 'y' }]);
  return { decks, bio, chem };
}
const fronts = async () => (await drafts()).map((d) => d.front).sort();

it('drops the remaining suggestions; new cards wait on, cards and schedule stay', async () => {
  await manySuggestions();
  const before = [await db.cards.toArray(), await db.reviewLogs.toArray()];
  expect(await openSuggestions()).toMatchObject({ begun: 0, ids: { length: 7 } });
  await discardSuggestions();
  expect(await fronts()).toEqual(['Auch neu', 'Ganz neu']);
  expect([await db.cards.toArray(), await db.reviewLogs.toArray()]).toEqual(before);
  expect((await openSuggestions()).ids).toEqual([]);
});

it('keeps the other parts once one part of a split card was taken', async () => {
  const { bio } = await manySuggestions();
  await acceptRevision((await drafts()).find((d) => d.front === 'B1')!);
  const before = await db.cards.toArray();
  expect(before.find((c) => c.id === bio[1])!.suspended).toBe(true);
  expect(await openSuggestions()).toMatchObject({ begun: 2, ids: { length: 4 } });
  await discardSuggestions();
  // C was split as well, but nothing of it was taken: it is still learned as it is.
  expect(await fronts()).toEqual(['Auch neu', 'B2', 'B3', 'Ganz neu']);
  expect(await db.cards.toArray()).toEqual(before);
});

it('while checking one deck only its suggestions go; what lost its card counts as new', async () => {
  const { decks, bio } = await manySuggestions();
  await db.cards.delete(bio[0]!);
  await discardSuggestions(decks[0]!.id);
  expect(await fronts()).toEqual(['A neu', 'Auch neu', 'D neu', 'Ganz neu']);
});

it('a suspended card is learned again once its suggestion is accepted, with its schedule', async () => {
  const deck = await createDeck('Biologie', 'theorie');
  const { id } = await createCard({ deckId: deck.id, front: 'Alt', back: 'x', weight: 2 });
  const old = await recordReview(id, Rating.Good, 's', 1000);
  await setSuspended(id, true);
  const give = () => addDrafts(deck.id, [{ id: shortId(id), front: 'Alt', back: 'x', why: 'fehlt sonst' }]);
  await give();
  expect((await openSuggestions()).ids).toHaveLength(1);
  await discardSuggestions();
  expect(await db.cards.get(id)).toMatchObject({ suspended: true });
  await give();
  await acceptRevision((await drafts())[0]!);
  expect(await db.cards.get(id)).toMatchObject({ suspended: false, front: 'Alt', weight: 2, fsrs: old.fsrs });
});

it('parts suggested for a card that was suspended all along can be dropped', async () => {
  const { bio } = await manySuggestions();
  await setSuspended(bio[1]!, true);
  expect(await openSuggestions()).toMatchObject({ begun: 0, ids: { length: 7 } });
});
