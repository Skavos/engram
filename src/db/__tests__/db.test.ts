import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { db } from '../db';
import { parseImport } from '../importSchema';
import { acceptDraft, addDrafts, createCard, createDeck, getSettings, recordReview, todayLogs, updateSettings } from '../repo';
import { exportBackup, restoreBackup } from '../backup';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('JSON-Import (Zod)', () => {
  it('accepts the prompt format, also wrapped in a code fence', () => {
    const r = parseImport(
      'Hier die Karten:\n```json\n[{"front":"Was ist $E=mc^2$?","back":"Energie-Masse-Äquivalenz.","source":{"doc":"VL3.pdf","page":"12"},"topic":"Physik"}]\n```',
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.cards[0]).toEqual({
      front: 'Was ist $E=mc^2$?',
      back: 'Energie-Masse-Äquivalenz.',
      source: { doc: 'VL3.pdf', page: 12 },
      topic: 'Physik',
    });
  });

  it('explains errors per card in German', () => {
    const r = parseImport('[{"front":"A"},{"front":"B","back":""}]');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toMatch(/^Karte 1: .*back/);
      expect(r.errors[1]).toMatch(/^Karte 2: .*leer/);
    }
    const bad = parseImport('{nope');
    expect(bad.ok).toBe(false);
  });
});

describe('Prüf-Flow (§4)', () => {
  it('imported cards are drafts until accepted', async () => {
    const deck = await createDeck('Psychologie', 'theorie');
    const r = parseImport('[{"front":"F1","back":"B1","topic":"T"},{"front":"F2","back":"B2"}]');
    if (!r.ok) throw new Error('parse');
    await addDrafts(deck.id, r.cards);
    expect(await db.cards.count()).toBe(0);
    const [first] = await db.drafts.orderBy('importedAt').toArray();
    await acceptDraft(first!, 3, 'In eigenen Worten: …');
    const cards = await db.cards.toArray();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ front: 'F1', weight: 3, topic: 'T', explanation: 'In eigenen Worten: …' });
    expect(await db.drafts.count()).toBe(1);
  });
});

describe('Reviews + Backup (§7)', () => {
  it('records a review with session id and survives an export/import round trip', async () => {
    const deck = await createDeck('Mathe', 'mint');
    const card = await createCard({ deckId: deck.id, front: 'Q', back: 'A', weight: 2 });
    const now = new Date();
    await recordReview(card.id, Rating.Good, 'sess-1', 4200, now);
    const logs = await todayLogs(now);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ cardId: card.id, sessionId: 'sess-1', durationMs: 4200, rating: Rating.Good });
    expect((await getSettings()).lastActiveAt?.getTime()).toBe(now.getTime());
    await updateSettings({ studyCue: 'In der Bahn', studyCueElse: 'Abends', studyCueAsked: true });

    const json = await exportBackup();
    await Promise.all(db.tables.map((t) => t.clear()));
    const res = await restoreBackup(json);
    expect(res).toEqual({ ok: true, cards: 1, decks: 1 });
    const restored = await db.cards.get(card.id);
    expect(restored?.fsrs.due).toBeInstanceOf(Date);
    expect(restored?.fsrs.reps).toBe(1);
    expect(await db.reviewLogs.count()).toBe(1);
    expect((await getSettings()).lastBackupAt).toBeInstanceOf(Date);
    expect(await getSettings()).toMatchObject({ studyCue: 'In der Bahn', studyCueElse: 'Abends', studyCueAsked: true });
  });

  it('restores its part of a common backup (Tresor), refuses one without it', async () => {
    await createDeck('Physik', 'mint');
    const common = `{"format":"tresor-sicherung","version":1,"apps":{"recall":${await exportBackup()}}}`;
    await db.decks.clear();
    expect(await restoreBackup(common)).toMatchObject({ ok: true, decks: 1 });
    expect((await restoreBackup('{"format":"tresor-sicherung","version":1,"apps":{}}')).ok).toBe(false);
    expect(await db.decks.count()).toBe(1);
  });

  it('rejects foreign files without touching data', async () => {
    await createDeck('Bleibt', 'theorie');
    const res = await restoreBackup('{"hello":1}');
    expect(res.ok).toBe(false);
    expect(await db.decks.count()).toBe(1);
  });
});

describe('Phase 3: Kartentypen im Import', () => {
  it('accepts method and steps cards, keeps them through review and backup', async () => {
    const deck = await createDeck('Analysis', 'mint');
    const r = parseImport(
      JSON.stringify([
        { type: 'method', front: 'Integral eines Produkts', back: 'Partielle Integration – ein Faktor wird beim Ableiten einfacher.' },
        { type: 'steps', front: 'Löse $2x+3=7$', steps: ['$2x = 4$', '$x = 2$'], back: 'Erst isolieren, dann teilen.' },
        { type: 'steps', front: 'Zu kurz', steps: ['nur einer'], back: 'x' },
      ]),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/^Karte 3: .*2 Schritte/);
    const good = parseImport(
      JSON.stringify([
        { type: 'method', front: 'Integral eines Produkts', back: 'Partielle Integration.' },
        { type: 'steps', front: 'Löse $2x+3=7$', steps: ['$2x = 4$', '$x = 2$'], back: 'Isolieren, teilen.' },
      ]),
    );
    if (!good.ok) throw new Error('parse');
    await addDrafts(deck.id, good.cards);
    for (const d of await db.drafts.orderBy('importedAt').toArray()) await acceptDraft(d, 2);
    const json = await exportBackup();
    await Promise.all(db.tables.map((t) => t.clear()));
    await restoreBackup(json);
    const cards = await db.cards.toArray();
    const method = cards.find((c) => c.front.startsWith('Integral'));
    const steps = cards.find((c) => c.front.startsWith('Löse'));
    expect(method?.cardType).toBe('method');
    expect(steps?.cardType).toBe('steps');
    expect(steps?.steps).toEqual(['$2x = 4$', '$x = 2$']);
  });
});
