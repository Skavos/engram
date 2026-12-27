import { nextTone } from '../core/tones';
import { State } from 'ts-fsrs';
import { ankiTextHash, convertCollection, type ImportedCard } from '../core/anki';
import { configureScheduler, parseWeights } from '../core/scheduler';
import type { Card, Deck, DeckKind, ReviewLogEntry } from '../core/types';
import { contentChanged } from '../core/leech';
import { OPTIMIZE_MIN_REVIEWS } from '../core/optimize';
import { db, type MediaRow } from '../db/db';
import { getSettings, uid, updateSettings } from '../db/repo';
import { isImage, mimeFor, prepareImage, renderOcclusion } from './images';
import type { AnkiFile } from './read';

/**
 * Anki import, decided with the user (Dec. 2026):
 * - cards come over directly with their progress – they were curated and studied in Anki already;
 * - suspended stays suspended, „Klausurfrage“ tags become „sehr wichtig“;
 * - Recall is the place to learn from now on: a second import adds new cards and takes over
 *   texts corrected in Anki, but never touches progress, weight or suspension of cards already
 *   studied here, nor own edits. Cards that only came as text so far catch up on their progress.
 */

export const ANKI_SESSION = 'anki-import';

export interface DeckPlan {
  name: string;
  existing: boolean;
  cards: number;
  studied: number;
  suspended: number;
}

export interface ImportPlan {
  file: AnkiFile;
  decks: DeckPlan[];
  /** Cards that will be added. */
  added: ImportedCard[];
  /** Cards already here whose text changed in Anki. */
  updated: Array<{ id: string; card: ImportedCard }>;
  /** Cards already here but never studied here, which get Anki's progress now (e.g. after a text import). */
  caughtUp: Array<{ id: string; card: ImportedCard }>;
  /** Cards already here whose pictures were missing so far and are in this file. */
  refilled: ImportedCard[];
  /** Cards already here, nothing to do. */
  unchanged: number;
  skipped: number;
  reviews: number;
  images: number;
  missingMedia: string[];
  /** Anki's FSRS parameters, validated – and whether they will replace the current ones. */
  params?: { w: number[]; adopt: boolean };
}

const MINT = /mathe|informatik|statistik|analysis|algebra|programm|physik|logik|algorithm|stochastik|numerik|machine learning|\bki\b/i;

function deckKind(name: string): DeckKind {
  return MINT.test(name) ? 'mint' : 'theorie';
}

/** Names of the pictures a card shows. */
function picturesOf(c: ImportedCard): string[] {
  return c.occlusion ? [...c.media, c.occlusion.frontName, c.occlusion.backName] : c.media;
}

/** The file a picture comes from: drawn occlusion pictures come from their original. */
function sourceOf(c: ImportedCard, name: string): string {
  const o = c.occlusion;
  return o && (name === o.frontName || name === o.backName) ? o.image : name;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function planImport(file: AnkiFile, now = new Date()): Promise<ImportPlan> {
  const conv = convertCollection(file.collection, now);
  const [decks, existingCards, settings, mediaNames] = await Promise.all([
    db.decks.toArray(),
    db.cards.toArray(),
    getSettings(),
    db.media.toCollection().primaryKeys(),
  ]);
  const haveMedia = new Set(mediaNames);
  const byKey = new Map(existingCards.filter((c) => c.ankiKey).map((c) => [c.ankiKey!, c]));

  const added: ImportedCard[] = [];
  const updated: ImportPlan['updated'] = [];
  const caughtUp: ImportPlan['caughtUp'] = [];
  const refilled: ImportedCard[] = [];
  let unchanged = 0;
  for (const c of conv.cards) {
    const have = byKey.get(c.key);
    if (!have) {
      added.push(c);
      continue;
    }
    const changed = have.ankiHash !== ankiTextHash(c);
    // The text export has no real creation date, so a differing one marks a card that came as text.
    const cameAsText = have.createdAt.getTime() !== c.createdAt.getTime();
    const untouched = have.fsrs.state === State.New && have.fsrs.reps === 0;
    const catchUp = file.kind === 'package' && untouched && (c.studied || (cameAsText && c.suspended));
    const refill = !changed && picturesOf(c).some((m) => !haveMedia.has(m) && file.media.has(sourceOf(c, m)));
    if (changed) updated.push({ id: have.id, card: c });
    if (catchUp) caughtUp.push({ id: have.id, card: c });
    if (refill) refilled.push(c);
    if (!changed && !catchUp && !refill) unchanged++;
  }

  const deckPlans: DeckPlan[] = conv.decks.map((name) => {
    const inDeck = added.filter((c) => c.deckName === name);
    return {
      name,
      existing: decks.some((d) => sameName(d.name, name)),
      cards: inDeck.length,
      studied: inDeck.filter((c) => c.studied).length,
      suspended: inDeck.filter((c) => c.suspended).length,
    };
  });

  const needed = new Set<string>();
  for (const c of [...added, ...updated.map((u) => u.card), ...refilled]) {
    c.media.forEach((m) => needed.add(m));
    if (c.occlusion) needed.add(c.occlusion.image);
  }
  const missingMedia = [...needed].filter((n) => !file.media.has(n) && !haveMedia.has(n));

  let params: ImportPlan['params'];
  if (file.collection.params) {
    const parsed = parseWeights(file.collection.params.join(','));
    if (parsed.ok) {
      const differs = !settings.fsrsWeights || settings.fsrsWeights.some((x, i) => Math.abs(x - (parsed.w[i] ?? NaN)) > 1e-4);
      // Own fitted values (auto) stay: the optimiser compares them on the imported history anyway.
      params = { w: parsed.w, adopt: differs && settings.fsrsSource !== 'auto' };
    }
  }

  return {
    file,
    decks: deckPlans.filter((d) => d.cards > 0),
    added,
    updated,
    caughtUp,
    refilled,
    unchanged,
    skipped: conv.skipped,
    reviews: [...added, ...caughtUp.map((u) => u.card)].reduce((n, c) => n + c.logs.length, 0),
    images: [...needed].filter((n) => file.media.has(n) && isImage(n)).length + [...added, ...refilled].filter((c) => c.occlusion && file.media.has(c.occlusion.image)).length,
    missingMedia,
    params,
  };
}

export interface ImportResult {
  added: number;
  updated: number;
  /** Cards already here that got their progress from Anki. */
  caughtUp: number;
  decks: number;
  reviews: number;
  paramsAdopted: boolean;
  /** Enough history for the optimiser to fit own parameters right away. */
  optimizeNow: boolean;
}

export async function applyImport(plan: ImportPlan, onProgress?: (done: number, total: number) => void): Promise<ImportResult> {
  const { file } = plan;
  const cards = [...plan.added, ...plan.updated.map((u) => u.card), ...plan.refilled];

  // 1 · Media: originals the texts use (shrunk), plus drawn occlusion pictures.
  const originals = new Set<string>();
  for (const c of cards) c.media.forEach((m) => originals.add(m));
  const occlusions = cards.filter((c) => c.occlusion);
  const total = originals.size + occlusions.length;
  let done = 0;
  const media: MediaRow[] = [];
  for (const name of originals) {
    const bytes = file.media.get(name);
    if (bytes) media.push({ name, ...(isImage(name) ? await prepareImage(name, bytes) : { type: mimeFor(name), bytes }) });
    onProgress?.(++done, total);
  }
  for (const c of occlusions) {
    const spec = c.occlusion!;
    const bytes = file.media.get(spec.image);
    if (bytes) {
      try {
        const r = await renderOcclusion(spec, bytes);
        media.push({ name: spec.frontName, type: r.type, bytes: r.front }, { name: spec.backName, type: r.type, bytes: r.back });
      } catch {
        /* the card still imports; its picture shows as missing */
      }
    }
    onProgress?.(++done, total);
  }

  // 2 · Decks, cards, history – one transaction, all or nothing.
  const result = await db.transaction('rw', [db.decks, db.cards, db.reviewLogs, db.media], async () => {
    const decks = await db.decks.toArray();
    const deckIds = new Map<string, string>();
    let createdDecks = 0;
    for (const name of new Set(plan.added.map((c) => c.deckName))) {
      const have = decks.find((d) => sameName(d.name, name));
      if (have) deckIds.set(name, have.id);
      else {
        const deck: Deck = { id: uid(), name, kind: deckKind(name), tone: nextTone(decks) };
        decks.push(deck);
        await db.decks.add(deck);
        deckIds.set(name, deck.id);
        createdDecks++;
      }
    }

    const newCards: Card[] = [];
    const logs: ReviewLogEntry[] = [];
    for (const c of plan.added) {
      const id = uid();
      const deckId = deckIds.get(c.deckName)!;
      newCards.push({
        id,
        deckId,
        front: c.front,
        back: c.back,
        ...(c.explanation ? { explanation: c.explanation } : {}),
        ...(c.topic ? { topic: c.topic } : {}),
        weight: c.weight,
        fsrs: c.fsrs,
        suspended: c.suspended,
        createdAt: c.createdAt,
        ankiKey: c.key,
        ankiHash: ankiTextHash(c),
      });
      for (const l of c.logs) logs.push({ ...l, cardId: id, deckId, sessionId: ANKI_SESSION });
    }
    await db.cards.bulkAdd(newCards);
    for (const { id, card: c } of plan.caughtUp) {
      const have = await db.cards.get(id);
      if (!have) continue;
      await db.cards.update(id, { fsrs: c.fsrs, suspended: c.suspended, createdAt: c.createdAt });
      for (const l of c.logs) logs.push({ ...l, cardId: id, deckId: have.deckId, sessionId: ANKI_SESSION });
    }
    await db.reviewLogs.bulkAdd(logs);

    for (const { id, card } of plan.updated) {
      const before = await db.cards.get(id);
      if (!before) continue;
      const next = { front: card.front, back: card.back, explanation: card.explanation };
      await db.cards.update(id, {
        ...next,
        ankiHash: ankiTextHash(card),
        ...(contentChanged(before, next) ? { lapseBaseline: before.fsrs.lapses, freshSince: new Date() } : {}),
      });
    }
    await db.media.bulkPut(media);
    return { added: newCards.length, updated: plan.updated.length, caughtUp: plan.caughtUp.length, decks: createdDecks, reviews: logs.length };
  });

  // 3 · Anki's own parameters, when Recall has none of its own yet.
  let paramsAdopted = false;
  if (plan.params?.adopt) {
    await updateSettings({ fsrsWeights: plan.params.w, fsrsSource: 'anki' });
    configureScheduler(plan.params.w);
    paramsAdopted = true;
  }
  const totalReviews = await db.reviewLogs.count();
  return { ...result, paramsAdopted, optimizeNow: result.reviews > 0 && totalReviews >= OPTIMIZE_MIN_REVIEWS };
}
