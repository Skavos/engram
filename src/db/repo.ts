import { nextTone } from '../core/tones';
import { newFsrsCard, rate, type Grade } from '../core/scheduler';
import { learningDayKey, learningDayStart } from '../core/time';
import { DEFAULT_DAILY_MINUTES } from '../core/goal';
import { toSuggestions } from '../core/improve';
import { contentChanged } from '../core/leech';
import { noteKey } from '../core/siblings';
import type { Card, CardSource, CardType, Deck, DeckKind, ReviewLogEntry, Settings, Weight } from '../core/types';
import type { ImportCard } from './importSchema';
import { db, type DraftCard } from './db';

export const uid = (): string => crypto.randomUUID();

/* ---------- Settings ---------- */

export const DEFAULT_SETTINGS: Settings = { dailyMinutes: DEFAULT_DAILY_MINUTES };

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get('settings');
  if (!row) return { ...DEFAULT_SETTINGS };
  const { key: _key, ...rest } = row;
  return { ...DEFAULT_SETTINGS, ...rest };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, key: 'settings' });
}

/* ---------- Decks ---------- */

export async function createDeck(name: string, kind: DeckKind, examDate?: string): Promise<Deck> {
  const tone = nextTone(await db.decks.toArray());
  const deck: Deck = { id: uid(), name: name.trim(), kind, tone, ...(examDate ? { examDate } : { examStatus: 'unknown' as const }) };
  await db.decks.add(deck);
  return deck;
}

/** Decks from before the colours (or from an old backup) get one; existing colours never change. */
export function withTones(decks: readonly Deck[]): Deck[] {
  const out: Deck[] = decks.map((d) => ({ ...d }));
  for (const d of out) d.tone ??= nextTone(out);
  return out;
}

export async function ensureTones(): Promise<void> {
  const decks = await db.decks.toArray();
  if (decks.every((d) => d.tone)) return;
  await db.decks.bulkPut(withTones(decks));
}

export async function updateDeck(id: string, patch: Partial<Omit<Deck, 'id'>>): Promise<void> {
  await db.decks.update(id, patch);
}

export async function deleteDeck(id: string): Promise<void> {
  await db.transaction('rw', [db.decks, db.cards, db.reviewLogs, db.drafts], async () => {
    await db.cards.where('deckId').equals(id).delete();
    await db.reviewLogs.where('deckId').equals(id).delete();
    await db.drafts.where('deckId').equals(id).delete();
    await db.decks.delete(id);
  });
}

/* ---------- Cards ---------- */

export interface CardInput {
  deckId: string;
  front: string;
  back: string;
  explanation?: string;
  source?: CardSource;
  topic?: string;
  cardType?: CardType;
  steps?: string[];
  weight: Weight;
}

function clean(input: CardInput): CardInput {
  const opt = (s?: string) => (s && s.trim() ? s.trim() : undefined);
  return {
    deckId: input.deckId,
    front: input.front.trim(),
    back: input.back.trim(),
    explanation: opt(input.explanation),
    source: input.source?.doc.trim() ? { doc: input.source.doc.trim(), page: input.source.page } : undefined,
    topic: opt(input.topic),
    ...typeFields(input.cardType, input.steps),
    weight: input.weight,
  };
}

function typeFields(cardType?: CardType, steps?: string[]): Pick<CardInput, 'cardType' | 'steps'> {
  const cleanSteps = steps?.map((s) => s.trim()).filter(Boolean);
  if (cardType === 'steps' && cleanSteps && cleanSteps.length >= 2) return { cardType, steps: cleanSteps };
  if (cardType === 'method') return { cardType, steps: undefined };
  return { cardType: undefined, steps: undefined };
}

export async function createCard(input: CardInput, now = new Date()): Promise<Card> {
  const card: Card = { id: uid(), ...clean(input), fsrs: newFsrsCard(now), suspended: false, createdAt: now };
  await db.cards.add(card);
  return card;
}

/** Several cards from one sentence or picture – they know each other as siblings (core/siblings). */
export async function createSiblings(common: Omit<CardInput, 'front' | 'back'>, sides: Array<{ front: string; back: string }>, now = new Date()): Promise<Card[]> {
  const noteId = uid();
  const cards = sides.map((s, i): Card => {
    const at = new Date(now.getTime() + i); // keeps the order
    return { id: uid(), ...clean({ ...common, ...s }), fsrs: newFsrsCard(at), suspended: false, createdAt: at, ...(sides.length > 1 ? { noteId } : {}) };
  });
  await db.cards.bulkAdd(cards);
  return cards;
}

export async function updateCard(id: string, input: CardInput): Promise<void> {
  const c = clean(input);
  const before = await db.cards.get(id);
  // A reworded card starts fresh – old lapses belonged to the old wording.
  const fresh = before && contentChanged(before, c) ? { lapseBaseline: before.fsrs.lapses } : {};
  // explicit undefined so cleared optional fields are removed
  await db.cards.update(id, {
    ...fresh,
    deckId: c.deckId,
    front: c.front,
    back: c.back,
    weight: c.weight,
    explanation: c.explanation,
    source: c.source,
    topic: c.topic,
    cardType: c.cardType,
    steps: c.steps,
  });
}

/** „Passt so“: keep the card as it is; it is marked again only after new lapses. */
export async function keepCard(id: string): Promise<void> {
  const c = await db.cards.get(id);
  if (c) await db.cards.update(id, { lapseBaseline: c.fsrs.lapses });
}

export async function setSuspended(id: string, suspended: boolean): Promise<void> {
  await db.cards.update(id, { suspended });
}

export async function deleteCard(id: string): Promise<void> {
  await db.transaction('rw', [db.cards, db.reviewLogs], async () => {
    await db.reviewLogs.where('cardId').equals(id).delete();
    await db.cards.delete(id);
  });
}

/* ---------- Reviews ---------- */

export async function recordReview(
  cardId: string,
  grade: Grade,
  sessionId: string,
  durationMs: number,
  now = new Date(),
): Promise<Card> {
  return db.transaction('rw', [db.cards, db.reviewLogs, db.settings], async () => {
    const card = await db.cards.get(cardId);
    if (!card) throw new Error('Karte nicht gefunden');
    const { card: next, log } = rate(card.fsrs, grade, now);
    const updated: Card = { ...card, fsrs: next };
    await db.cards.put(updated);
    await db.reviewLogs.add({ ...log, cardId, deckId: card.deckId, sessionId, durationMs });
    await updateSettings({ lastActiveAt: now });
    return updated;
  });
}

export async function logsSince(since: Date): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.where('review').aboveOrEqual(since).toArray();
}

export async function todayLogs(now = new Date()): Promise<ReviewLogEntry[]> {
  return logsSince(learningDayStart(now));
}

export async function recentDurations(limit = 200): Promise<number[]> {
  const logs = await db.reviewLogs.orderBy('review').reverse().limit(limit).toArray();
  return logs.map((l) => l.durationMs).filter((d): d is number => typeof d === 'number');
}

export async function activeDayKeys(since: Date): Promise<Set<string>> {
  const logs = await logsSince(learningDayStart(since));
  return new Set(logs.map((l) => learningDayKey(l.review)));
}

/* ---------- Import → Prüfen ---------- */

export async function addDrafts(deckId: string, items: ImportCard[], now = new Date()): Promise<number> {
  // Answers to „Karten verbessern“ carry the ids of existing cards, wherever they are pasted.
  const suggestions = toSuggestions(items, items.some((it) => it.id) ? await db.cards.toArray() : [], deckId);
  const drafts: DraftCard[] = suggestions.map((it, i) => ({
    id: uid(),
    deckId: it.deckId,
    ...(it.revises ? { revises: it.revises } : {}),
    ...(it.split ? { split: true } : {}),
    ...(it.why ? { why: it.why } : {}),
    front: it.front,
    back: it.back,
    source: it.source,
    topic: it.topic,
    ...typeFields(it.type, it.steps),
    importedAt: new Date(now.getTime() + i), // keeps import order
  }));
  await db.transaction('rw', db.drafts, async () => {
    // A newer suggestion for the same card replaces the one still waiting.
    const again = new Set(drafts.map((d) => d.revises).filter(Boolean));
    if (again.size) await db.drafts.filter((d) => !!d.revises && again.has(d.revises)).delete();
    await db.drafts.bulkAdd(drafts);
  });
  return drafts.length;
}

/**
 * Accept a suggestion for an existing card. A reworded card asks for the same knowledge, so it keeps
 * its schedule and history. The parts of a split card are new questions and start fresh; the old card
 * is suspended, not deleted – history and Anki link stay.
 */
export async function acceptRevision(draft: DraftCard): Promise<Card | undefined> {
  return db.transaction('rw', [db.cards, db.drafts], async () => {
    const old = draft.revises ? await db.cards.get(draft.revises) : undefined;
    if (!old) return undefined;
    const input: CardInput = {
      deckId: old.deckId,
      front: draft.front,
      back: draft.back,
      explanation: old.explanation,
      source: draft.source,
      topic: draft.topic,
      cardType: draft.cardType,
      steps: draft.steps,
      weight: old.weight,
    };
    let card: Card;
    if (draft.split) {
      card = await createCard(input);
      card.noteId = noteKey(old);
      await db.cards.update(card.id, { noteId: card.noteId });
      await setSuspended(old.id, true);
    } else {
      await updateCard(old.id, input);
      card = (await db.cards.get(old.id))!;
    }
    await db.drafts.delete(draft.id);
    return card;
  });
}

/** Accept a reviewed draft: it becomes an active card only now. */
export async function acceptDraft(draft: DraftCard, weight: Weight, explanation?: string): Promise<Card> {
  return db.transaction('rw', [db.cards, db.drafts], async () => {
    const card = await createCard({
      deckId: draft.deckId,
      front: draft.front,
      back: draft.back,
      source: draft.source,
      topic: draft.topic,
      cardType: draft.cardType,
      steps: draft.steps,
      explanation,
      weight,
    });
    await db.drafts.delete(draft.id);
    return card;
  });
}

export async function updateDraft(id: string, patch: Partial<Pick<DraftCard, 'front' | 'back' | 'steps'>>): Promise<void> {
  await db.drafts.update(id, patch);
}

export async function discardDraft(id: string): Promise<void> {
  await db.drafts.delete(id);
}
