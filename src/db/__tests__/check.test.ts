import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { Rating } from 'ts-fsrs';
import { readCheck } from '../../core/check';
import { shortId } from '../../core/improve';
import { topicKey } from '../../core/topics';
import { deckRound, fullRound, loadDayContext } from '../../ui/plan';
import { beginRound } from '../../ui/round';
import { exportBackup, restoreBackup } from '../backup';
import { db } from '../db';
import { importPrompt, IMPORT_PROMPT, parseCheck, parseImport, parseTopics } from '../importSchema';
import { acceptDraft, acceptRevision, addDrafts, createCard, createDeck, dropDoubleDrafts, recordReview, setSuspended, setTopics, undoDecision } from '../repo';

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  await Promise.all(db.tables.map((t) => t.clear()));
});
const drafts = () => db.drafts.orderBy('importedAt').toArray();

async function checked(answer: (a: string, b: string) => unknown[]) {
  const deck = await createDeck('Nudges', 'theorie');
  const a = await createCard({ deckId: deck.id, front: 'Was ist ein Nudge?', back: 'Ein Stups', topic: 'Grundlagen', weight: 1 });
  const b = await createCard({ deckId: deck.id, front: 'Definiere Nudge', back: 'Stups', topic: 'Grundlagen', weight: 2 });
  const r = parseCheck(JSON.stringify(answer(shortId(a.id), shortId(b.id))));
  if (!r.ok) throw new Error(r.errors.join());
  const cards = await db.cards.toArray();
  const { items, remarks, overview } = readCheck(r.cards, cards, deck.id);
  await addDrafts(deck.id, items, new Date(), remarks);
  return { deck, a, b, overview };
}

it('a whole answer becomes suggestions, nothing changes before they are accepted – and all can be undone', async () => {
  const { a, b, overview } = await checked((x, y) => [
    { overview: [{ topic: 'Grundlagen', state: 'gut', missing: '' }, { topic: 'Sludge', state: 'Fehlt', missing: 'alles' }], read: ['Folien.pdf, S. 1-20'] },
    { front: 'Was ist Sludge?', back: 'Schädliche Reibung', topic: 'grundlagen', importance: '3', why: 'Lernziel 2' },
    { id: x, same: y },
  ]);
  expect(overview!.topics).toEqual([{ topic: 'Grundlagen', state: 'gut' }, { topic: 'Sludge', state: 'fehlt', missing: 'alles' }]);
  const before = await db.cards.toArray();
  const [fresh, double] = await drafts();
  expect(fresh).toMatchObject({ topic: 'Grundlagen', weight: 3, why: 'Lernziel 2' });
  expect(double).toMatchObject({ revises: b.id, keeps: a.id });
  // Survives a backup.
  await restoreBackup(await exportBackup());
  expect((await drafts())[1]).toMatchObject({ keeps: a.id });

  const card = await acceptDraft(fresh!, 2);
  const paused = await acceptRevision(double!);
  expect(paused).toMatchObject({ id: b.id, suspended: true });
  expect(await db.cards.get(a.id)).toEqual(a);
  await undoDecision({ draft: double!, old: b, card: paused });
  await undoDecision({ draft: fresh!, card });
  expect(await db.cards.toArray()).toEqual(before);
  expect(await drafts()).toHaveLength(2);
});

it('a new importance leaves text, schedule and today’s rounds alone', async () => {
  const { deck, a } = await checked((x) => [{ id: x, importance: 3, why: 'mehrfach betont' }]);
  const old = await recordReview(a.id, Rating.Good, 's', 1000);
  expect((await loadDayContext()).resting.size).toBe(0);
  const [d] = await drafts();
  expect(await acceptRevision(d!)).toEqual({ ...old, weight: 3 });
  expect((await deckRound(deck.id))!.round!.count).toBe(2);
});

it('remarks about cards that are paused or gone disappear', async () => {
  const { a } = await checked((x, y) => [{ id: x, same: y }]);
  await setSuspended(a.id, true);
  await dropDoubleDrafts();
  expect(await drafts()).toEqual([]);
});

it('one topic can be gone through on its own, without starting the round through the deck', async () => {
  const { deck, a, b } = await checked(() => [{ overview: [], read: [] }]);
  await setTopics([{ name: 'Sludge', ids: [b.id] }]);
  expect(await db.cards.get(b.id)).toEqual({ ...b, topic: 'Sludge' });
  const topic = topicKey('Sludge');
  beginRound(deck.id, new Date(), topic);
  const ctx = await loadDayContext();
  expect(fullRound(ctx, deck, topic)).toMatchObject({ started: true, cards: [{ id: b.id }] });
  expect(fullRound(ctx, deck)).toMatchObject({ started: false });
  expect(fullRound(ctx, deck).cards.map((c) => c.id).sort()).toEqual([a.id, b.id].sort());
});

it('the import prompt keeps the template and adds the topics in use', () => {
  const p = importPrompt('theorie', ['Framing', 'Sludge']);
  expect(p.startsWith(IMPORT_PROMPT)).toBe(true);
  expect(p).toContain('„Framing“, „Sludge“');
  expect(p).toContain('"importance"');
});

it('reads what models get slightly wrong, and tells the answers apart', () => {
  expect(parseImport('[{"front":"a","back":"b","importance":7}]')).toMatchObject({ ok: true, cards: [{ front: 'a' }] });
  expect(parseImport('[{"overview": []}]')).toMatchObject({ ok: false, errors: [expect.stringContaining('Abdeckung prüfen')] });
  expect(parseCheck('Hier:\n```json\n[{"overview":[{"topic":"A","state":"gut"}]},{"id":"12345678","same":"87654321"}')).toMatchObject({ ok: true, cut: true, cards: [{ read: [] }, { same: '87654321' }] });
  expect(parseCheck('[{"id":"12345678"}]').ok).toBe(false);
  expect(parseTopics('[{"topic":"A","cards":["1"]}]')).toEqual({ ok: true, cards: [{ topic: 'A', cards: ['1'] }] });
});
