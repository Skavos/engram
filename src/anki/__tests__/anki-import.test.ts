import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import initSqlJs from 'sql.js';
import { State } from 'ts-fsrs';
import { beforeEach, describe, expect, it } from 'vitest';
import { convertCollection } from '../../core/anki';
import { db } from '../../db/db';
import { exportBackup, restoreBackup } from '../../db/backup';
import { getSettings } from '../../db/repo';
import { applyImport, planImport } from '../apply';
import { readAnkiFile } from '../read';

/**
 * Fixtures exported by Anki itself (made-up content): sample.apkg in the current format
 * (zstd, protobuf), sample-legacy.apkg with „Unterstütze ältere Anki-Versionen“.
 * 21 cards in „Biologie“ and „Statistik::Grundlagen“ plus an image-occlusion note in Anki's
 * built-in deck (shown as „Standard“), 68 reviews.
 */
const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const loadSql = () => initSqlJs();
const NOW = new Date(Date.UTC(2026, 11, 21, 9));

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('Anki-Pakete lesen', () => {
  it('reads the current and the legacy format to the same result', async () => {
    const [modern, legacy] = await Promise.all([readAnkiFile(fixture('sample.apkg'), loadSql, NOW), readAnkiFile(fixture('sample-legacy.apkg'), loadSql, NOW)]);
    for (const f of [modern, legacy]) {
      expect(f.kind).toBe('package');
      expect(f.collection.hasScheduling).toBe(true);
      expect(f.collection.params).toHaveLength(21);
      expect(f.collection.params![0]).toBeCloseTo(0.212, 4);
      expect(f.media.has('zelle.png')).toBe(true);
      expect(f.media.get('zelle.png')!.slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    }
    const a = convertCollection(modern.collection, NOW);
    const b = convertCollection(legacy.collection, NOW);
    expect(a.cards.map((c) => [c.key, c.front, c.back, c.fsrs.stability, c.fsrs.due.getTime(), c.logs.length, c.suspended])).toEqual(
      b.cards.map((c) => [c.key, c.front, c.back, c.fsrs.stability, c.fsrs.due.getTime(), c.logs.length, c.suspended]),
    );
  });

  it('converts every kind of card with its progress', async () => {
    const f = await readAnkiFile(fixture('sample.apkg'), loadSql, NOW);
    const { cards, decks, skipped } = convertCollection(f.collection, NOW);
    expect(skipped).toBe(0);
    expect(decks).toEqual(expect.arrayContaining(['Biologie', 'Statistik']));
    expect(cards.length).toBe(21);
    expect(cards.filter((c) => c.studied).length).toBeGreaterThanOrEqual(15);
    expect(cards.reduce((n, c) => n + c.logs.length, 0)).toBe(68);

    const basic = cards.find((c) => c.front.startsWith('Frage 0:'))!;
    expect(basic).toMatchObject({ topic: 'Zelle · Aufbau', back: 'Antwort **0**\nzweite Zeile', weight: 3, deckName: 'Biologie' });
    expect(cards.find((c) => c.front.startsWith('Frage 1:'))!.weight).toBe(1);
    expect(cards.find((c) => c.front.startsWith('Frage 11:'))!.suspended).toBe(true);

    const studied = cards.find((c) => c.studied && c.fsrs.state === State.Review)!;
    expect(studied.fsrs.stability).toBeGreaterThan(0);
    expect(studied.fsrs.last_review).toBeInstanceOf(Date);
    expect(studied.logs.at(-1)!.review.getTime()).toBeLessThanOrEqual(NOW.getTime());

    const cloze = cards.filter((c) => c.front.startsWith('Mitochondrien'));
    expect(cloze.map((c) => c.back)).toEqual(['Kraftwerke', 'eigene DNA']);
    expect(cloze[0]!.explanation).toBe('Endosymbionten');

    expect(cards.find((c) => c.front === 'Tabelle?')!.back).toBe('| A | B |\n| --- | --- |\n| 1 | 2 \\| 3 |');
    expect(cards.find((c) => c.front.startsWith('Was zeigt'))!.media).toEqual(['zelle.png']);

    const io = cards.filter((c) => c.occlusion);
    expect(io.map((c) => c.occlusion!.ordinal)).toEqual([1, 2]);
    expect(io[0]!.front).toMatch(/^Zelle\n\n!\[\]\(<io-\w+-q\.webp>\)$/);
    expect(io[0]!.explanation).toBe('Kern');

    const stats = cards.filter((c) => c.deckName === 'Statistik');
    expect(stats.every((c) => c.topic === 'Grundlagen')).toBe(true);
    expect(stats.find((c) => c.front.includes('Erwartungswert'))!).toMatchObject({ front: 'Was ist der Erwartungswert von $X$?', back: '$$E[X]=\\sum x\\,p(x)$$' });
    expect(stats.filter((c) => c.front === 'Varianz' || c.back === 'Varianz')).toHaveLength(2); // reversed card
  });

  it('refuses files that are not from Anki', async () => {
    await expect(readAnkiFile(new TextEncoder().encode('hallo welt'), loadSql)).rejects.toThrow(/keine Anki-Datei/);
  });
});

describe('Anki-Import übernehmen', () => {
  it('imports decks, cards with progress, history, images and parameters – a second import adds nothing', async () => {
    const plan = await planImport(await readAnkiFile(fixture('sample.apkg'), loadSql, NOW), NOW);
    expect(plan.added).toHaveLength(21);
    expect(plan.reviews).toBe(68);
    expect(plan.params?.adopt).toBe(true);
    expect(plan.missingMedia).toEqual([]);

    const r = await applyImport(plan);
    expect(r).toMatchObject({ added: 21, decks: 3, reviews: 68, paramsAdopted: true });
    const cards = await db.cards.toArray();
    expect(cards).toHaveLength(21);
    expect(cards.every((c) => c.ankiKey)).toBe(true);
    expect(await db.reviewLogs.count()).toBe(68);
    expect((await db.decks.toArray()).map((d) => [d.name, d.kind]).sort()).toEqual([
      ['Biologie', 'theorie'],
      ['Standard', 'theorie'],
      ['Statistik', 'mint'],
    ]);
    expect(await db.media.get('zelle.png')).toMatchObject({ type: 'image/png' });
    const s = await getSettings();
    expect(s.fsrsSource).toBe('anki');
    expect(s.fsrsWeights![0]).toBeCloseTo(0.212, 4);

    // Same export again (legacy format): recognised, nothing duplicated.
    const again = await planImport(await readAnkiFile(fixture('sample-legacy.apkg'), loadSql, NOW), NOW);
    expect(again.added).toHaveLength(0);
    // Occlusion pictures cannot be drawn in Node, so those two cards still ask for theirs.
    expect(again.unchanged + again.refilled.filter((c) => c.occlusion).length).toBe(21);
    expect(again.params?.adopt).toBe(false);
  });

  it('a second import updates corrected texts but keeps the progress learned here', async () => {
    const file = await readAnkiFile(fixture('sample.apkg'), loadSql, NOW);
    await applyImport(await planImport(file, NOW));
    const card = (await db.cards.toArray()).find((c) => c.front.startsWith('Frage 3:'))!;
    await db.cards.update(card.id, { weight: 2, fsrs: { ...card.fsrs, reps: 99 } });

    const note = file.collection.notes.find((n) => n.fields[0]!.includes('Frage 3:'))!;
    note.fields[1] = 'Korrigierte Antwort';
    const plan = await planImport(file, NOW);
    expect(plan.updated).toHaveLength(1);
    await applyImport(plan);
    const after = (await db.cards.get(card.id))!;
    expect(after.back).toBe('Korrigierte Antwort');
    expect(after.weight).toBe(2);
    expect(after.fsrs.reps).toBe(99);
    expect(await db.cards.count()).toBe(21);
  });

  it('keeps own edits when the text did not change in Anki', async () => {
    const file = await readAnkiFile(fixture('sample.apkg'), loadSql, NOW);
    await applyImport(await planImport(file, NOW));
    const card = (await db.cards.toArray()).find((c) => c.front.startsWith('Frage 3:'))!;
    await db.cards.update(card.id, { back: 'Meine kürzere Antwort' });
    const plan = await planImport(file, NOW);
    expect(plan.updated).toHaveLength(0);
    // The occlusion pictures cannot be drawn in Node, so those two cards still ask for them.
    expect(plan.refilled.every((c) => c.occlusion)).toBe(true);
    await applyImport(plan);
    expect((await db.cards.get(card.id))!.back).toBe('Meine kürzere Antwort');
  });

  it('cards that came as text first catch up on progress, suspension and pictures from the package', async () => {
    const file = await readAnkiFile(fixture('sample.apkg'), loadSql, NOW);
    const col = file.collection;
    // The same notes as a text export: no progress, no media, no real creation dates.
    const later = NOW.getTime();
    const asText = {
      kind: 'text' as const,
      media: new Map(),
      collection: {
        ...col,
        params: undefined,
        hasScheduling: false,
        revlog: [],
        notes: col.notes.map((x) => ({ ...x, id: x.id + later })),
        cards: col.cards.map((x) => ({ ...x, nid: x.nid + later, type: 0, queue: 0, reps: 0, data: '' })),
      },
    };
    await applyImport(await planImport(asText, NOW));
    expect(await db.reviewLogs.count()).toBe(0);
    const touched = (await db.cards.toArray()).find((c) => c.front.startsWith('Frage 3:'))!;
    await db.cards.update(touched.id, { fsrs: { ...touched.fsrs, state: State.Review, reps: 1 } });

    const plan = await planImport(file, NOW);
    expect(plan.added).toHaveLength(0);
    expect(plan.updated).toHaveLength(0);
    await applyImport(plan);
    const cards = await db.cards.toArray();
    expect(cards.find((c) => c.front.startsWith('Frage 0:'))!.fsrs.reps).toBeGreaterThan(0);
    expect(cards.find((c) => c.front.startsWith('Frage 11:'))!.suspended).toBe(true);
    expect((await db.cards.get(touched.id))!.fsrs.reps).toBe(1); // studied here: stays
    expect(await db.media.get('zelle.png')).toBeTruthy();
    expect((await planImport(file, NOW)).caughtUp).toHaveLength(0);
  });

  it('does not replace parameters fitted here on own reviews', async () => {
    await db.settings.put({ key: 'settings', dailyMinutes: 15, maxMinutes: 15, fsrsWeights: Array(21).fill(0.5), fsrsSource: 'auto' });
    const plan = await planImport(await readAnkiFile(fixture('sample.apkg'), loadSql, NOW), NOW);
    expect(plan.params?.adopt).toBe(false);
  });

  it('backups carry the images and the Anki keys', async () => {
    await applyImport(await planImport(await readAnkiFile(fixture('sample.apkg'), loadSql, NOW), NOW));
    const json = await exportBackup();
    await Promise.all(db.tables.map((t) => t.clear()));
    const r = await restoreBackup(json);
    expect(r.ok).toBe(true);
    expect((await db.media.get('zelle.png'))!.bytes.slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
    expect((await db.cards.toArray()).every((c) => c.ankiKey)).toBe(true);
  });
});
