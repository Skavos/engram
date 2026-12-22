import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { shortId } from '../../core/improve';
import { db } from '../db';
import { parseImport } from '../importSchema';
import { acceptRevision, addDrafts, createCard, createDeck, discardDraft, recordReview } from '../repo';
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
  expect(await db.cards.toArray()).toEqual([{ ...old, front: 'Neu', back: 'Neue Antwort', lapseBaseline: 0 }]);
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
