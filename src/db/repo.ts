import { nextTone } from '../core/tones';
import { newFsrsCard, rate, Rating, type Grade } from '../core/scheduler';
import { addDays, learningDayStart } from '../core/time';
import { DEFAULT_MAX_MINUTES } from '../core/goal';
import { sameKey, surplusCards } from '../core/duplicates';
import { toSuggestions, type AnswerCard, type Suggestion } from '../core/improve';
import { knownTopics, sameTopic } from '../core/topics';
import { contentChanged, slippingCards } from '../core/leech';
import { noteKey } from '../core/siblings';
import { WHY_DAYS, whyForgotten, type Why } from '../core/why';
import type { Card, CardSource, CardType, Deck, DeckKind, ReviewLogEntry, Settings, Weight } from '../core/types';
import { db, type DraftCard } from './db';

export const uid = (): string => crypto.randomUUID();

/* ---------- Settings ---------- */

export const DEFAULT_SETTINGS: Settings = { maxMinutes: DEFAULT_MAX_MINUTES, dailyMinutes: 15 };

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get('settings');
  if (!row) return { ...DEFAULT_SETTINGS };
  const { key: _key, ...rest } = row;
  return { ...DEFAULT_SETTINGS, ...rest };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  // In one go: two changes at the same time must not undo each other.
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings()), ...patch, key: 'settings' });
  });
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
    const ids = await db.cards.where('deckId').equals(id).primaryKeys();
    await db.cards.bulkDelete(ids);
    // By card: cards moved away before keep their history.
    await db.reviewLogs.where('cardId').anyOf(ids).delete();
    await db.drafts.where('deckId').equals(id).delete();
    await db.decks.delete(id);
  });
}

/** „Themen aufräumen“: only the topic changes, everything else about the cards stays. */
export async function setTopics(topics: ReadonlyArray<{ name: string; ids: readonly string[] }>): Promise<void> {
  await db.transaction('rw', db.cards, async () => {
    for (const t of topics) await db.cards.where('id').anyOf([...t.ids]).modify({ topic: t.name });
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
  await db.transaction('rw', [db.cards, db.reviewLogs], () => putContent(id, c));
}

async function putContent(id: string, c: CardInput): Promise<void> {
  const before = await db.cards.get(id);
  // The history moves with the card, or deleting the old deck would take it along.
  if (before && before.deckId !== c.deckId) await db.reviewLogs.where('cardId').equals(id).modify({ deckId: c.deckId });
  // A reworded card starts fresh – old lapses belonged to the old wording.
  const fresh = before && contentChanged(before, c) ? { lapseBaseline: before.fsrs.lapses, freshSince: new Date() } : {};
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
  if (c) await db.cards.update(id, { lapseBaseline: c.fsrs.lapses, freshSince: new Date() });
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

/** Removes cards that exist twice in a deck; the best-learned one of each stays. */
export async function deleteDoubles(deckId: string): Promise<void> {
  await db.transaction('rw', [db.cards, db.reviewLogs], async () => {
    for (const c of surplusCards(await db.cards.where('deckId').equals(deckId).toArray())) await deleteCard(c.id);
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

/**
 * Takes the last answer to a card back, as if it had not been given. `before`: the card as it was then;
 * only the schedule is restored, texts edited since stay. False if the card or the answer is gone.
 */
export async function undoAnswer(before: Card, sessionId: string, lastActiveAt: Date | undefined): Promise<boolean> {
  return db.transaction('rw', [db.cards, db.reviewLogs, db.settings], async () => {
    const logs = await db.reviewLogs.where('cardId').equals(before.id).filter((l) => l.sessionId === sessionId).sortBy('id');
    const last = logs.at(-1);
    if (last?.id === undefined || !(await db.cards.get(before.id))) return false;
    await db.reviewLogs.delete(last.id);
    await db.cards.update(before.id, { fsrs: before.fsrs });
    // Otherwise the first answer after a break, taken back, would end the gentle start.
    await updateSettings({ lastActiveAt });
    return true;
  });
}

/**
 * An answer that says nothing about long-term memory (core/checking): learning time and the learning day
 * count, the schedule stays. Rating „Manual“ keeps it out of recall rate and parameter fitting.
 */
export async function recordPractice(cardId: string, sessionId: string, durationMs: number, now = new Date()): Promise<Card> {
  return db.transaction('rw', [db.cards, db.reviewLogs, db.settings], async () => {
    const card = await db.cards.get(cardId);
    if (!card) throw new Error('Karte nicht gefunden');
    const { state, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps } = card.fsrs;
    await db.reviewLogs.add({
      rating: Rating.Manual,
      state,
      due,
      stability,
      difficulty,
      elapsed_days,
      last_elapsed_days: elapsed_days,
      scheduled_days,
      learning_steps,
      review: now,
      cardId,
      deckId: card.deckId,
      sessionId,
      durationMs,
    });
    await updateSettings({ lastActiveAt: now });
    return card;
  });
}

/** Why so much of a deck was forgotten lately (core/why). */
export async function whyOf(deckId: string, now = new Date()): Promise<Why> {
  const [cards, logs] = await Promise.all([db.cards.where('deckId').equals(deckId).toArray(), logsSince(learningDayStart(addDays(now, -WHY_DAYS)), now)]);
  return whyForgotten(logs, cards, now);
}

/**
 * Which of these cards keep slipping, and how often each was forgotten: late, after weeks (core/leech),
 * or already in the first weeks, if clearly more often than the rest of the deck (core/why).
 */
export async function slippingOf(cards: readonly Card[]): Promise<Map<string, number>> {
  const out = slippingCards(cards, await db.reviewLogs.where('cardId').anyOf(cards.map((c) => c.id)).toArray());
  const asked = new Set(cards.filter((c) => !c.suspended).map((c) => c.id));
  for (const deckId of new Set(cards.map((c) => c.deckId)))
    for (const { id, missed } of (await whyOf(deckId)).tough) if (asked.has(id) && !out.has(id)) out.set(id, missed);
  return out;
}

export async function logsSince(since: Date, until?: Date): Promise<ReviewLogEntry[]> {
  const logs = db.reviewLogs.where('review');
  return (until ? logs.between(since, until, true, true) : logs.aboveOrEqual(since)).toArray();
}

export async function todayLogs(now = new Date()): Promise<ReviewLogEntry[]> {
  return logsSince(learningDayStart(now), now);
}

export async function recentDurations(limit = 200, now = new Date()): Promise<number[]> {
  const logs = await db.reviewLogs.where('review').belowOrEqual(now).reverse().limit(limit).toArray();
  return logs.map((l) => l.durationMs).filter((d): d is number => typeof d === 'number');
}

/* ---------- Import → Prüfen ---------- */

/** Returns how many cards now wait to be checked, and how many of the answer were there already. */
/** `remarks`: suggestions about existing cards whose text stays (core/check). */
export async function addDrafts(deckId: string, items: AnswerCard[], now = new Date(), remarks: Suggestion[] = []): Promise<{ added: number; known: number }> {
  return db.transaction('rw', [db.drafts, db.cards], async () => {
    const [cards, waiting] = await Promise.all([db.cards.toArray(), db.drafts.toArray()]);
    // Answers to „Karten verbessern“ carry the ids of existing cards, wherever they are pasted.
    const suggestions = [...toSuggestions(items, cards, deckId), ...remarks];
    const topics = new Map<string, string[]>();
    const topicsOf = (id: string) => {
      if (!topics.has(id)) topics.set(id, knownTopics([...cards, ...waiting].filter((c) => c.deckId === id)));
      return topics.get(id)!;
    };
    const topicFor = (id: string, wanted?: string) => {
      const topic = sameTopic(wanted, topicsOf(id));
      if (topic && !topicsOf(id).includes(topic)) topicsOf(id).push(topic); // the rest of the answer follows it
      return topic;
    };
    const have = new Set(cards.map((c) => c.deckId + sameKey(c)));
    // The same answer pasted twice: what waits is replaced, so the deck chosen last counts.
    const waitingByText = new Map(waiting.filter((d) => !d.revises).map((d) => [sameKey(d), d.id]));
    const replaced = new Set<string>();
    const drafts: DraftCard[] = [];
    let known = 0;
    for (const it of suggestions) {
      if (!it.revises || it.split) {
        const key = it.deckId + sameKey(it);
        if (have.has(key)) {
          known++;
          continue;
        }
        have.add(key);
        const old = waitingByText.get(sameKey(it));
        if (old && !it.revises) replaced.add(old);
      }
      drafts.push({
        id: uid(),
        deckId: it.deckId,
        ...(it.revises ? { revises: it.revises } : {}),
        ...(it.split ? { split: true } : {}),
        ...(it.keeps ? { keeps: it.keeps } : {}),
        ...(it.importance ? { weight: it.importance } : {}),
        ...(it.why ? { why: it.why } : {}),
        front: it.front,
        back: it.back,
        source: it.source,
        topic: topicFor(it.deckId, it.topic),
        ...typeFields(it.type, it.steps),
        importedAt: new Date(now.getTime() + drafts.length), // keeps import order
      });
    }
    // A newer suggestion for the same card replaces the one still waiting.
    const again = new Set(drafts.flatMap((d) => d.revises ?? []));
    for (const d of waiting) if (d.revises && again.has(d.revises)) replaced.add(d.id);
    await db.drafts.bulkDelete([...replaced]);
    await db.drafts.bulkAdd(drafts);
    return { added: drafts.length, known };
  });
}

/** Clears out what waits twice, or is a card already – left over from answers pasted twice. */
export async function dropDoubleDrafts(): Promise<void> {
  await db.transaction('rw', [db.drafts, db.cards], async () => {
    const cards = await db.cards.toArray();
    const seen = new Set(cards.map((c) => c.deckId + sameKey(c)));
    const active = new Set(cards.filter((c) => !c.suspended).map((c) => c.id));
    const double: string[] = [];
    for (const d of await db.drafts.orderBy('importedAt').toArray()) {
      // A remark about cards that are gone or paused by now has nothing left to say.
      if ((d.keeps && !(active.has(d.keeps) && active.has(d.revises!))) || (d.revises && d.weight && !active.has(d.revises))) {
        double.push(d.id);
        continue;
      }
      if (d.revises && !d.split) continue;
      const key = d.deckId + sameKey(d);
      if (seen.has(key)) double.push(d.id);
      else seen.add(key);
    }
    await db.drafts.bulkDelete(double);
  });
}

/**
 * Accept a suggestion for an existing card. A reworded card asks for the same knowledge, so it keeps
 * its schedule and history. The parts of a split card are new questions and start fresh; the old card
 * is suspended, not deleted – history and Anki link stay.
 */
export async function acceptRevision(draft: DraftCard): Promise<Card | undefined> {
  return db.transaction('rw', [db.cards, db.drafts, db.reviewLogs], async () => {
    // Already decided: a quick second tap must not create it twice.
    if (!(await db.drafts.get(draft.id))) return undefined;
    const old = draft.revises ? await db.cards.get(draft.revises) : undefined;
    if (!old) return undefined;
    if (draft.keeps) {
      await setSuspended(old.id, true);
      await db.drafts.delete(draft.id);
      return { ...old, suspended: true };
    }
    const input: CardInput = {
      deckId: old.deckId,
      front: draft.front,
      back: draft.back,
      explanation: old.explanation,
      source: draft.source,
      topic: draft.topic,
      cardType: draft.cardType,
      steps: draft.steps,
      weight: (!draft.split && draft.weight) || old.weight,
    };
    let card: Card;
    if (draft.split) {
      card = await createCard(input);
      card.noteId = noteKey(old);
      await db.cards.update(card.id, { noteId: card.noteId });
      await setSuspended(old.id, true);
    } else {
      await updateCard(old.id, input);
      if (old.suspended) await setSuspended(old.id, false); // the suggestion was to learn it again
      card = (await db.cards.get(old.id))!;
    }
    await db.drafts.delete(draft.id);
    return card;
  });
}

/** Accept a reviewed draft: it becomes an active card only now. */
export async function acceptDraft(draft: DraftCard, weight: Weight, explanation?: string): Promise<Card | undefined> {
  return db.transaction('rw', [db.cards, db.drafts], async () => {
    if (!(await db.drafts.get(draft.id))) return undefined;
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

/** Gives waiting cards another topic, all of a new one at once. */
export async function setDraftTopic(ids: readonly string[], topic: string | undefined): Promise<void> {
  await db.transaction('rw', db.drafts, async () => {
    for (const id of ids) await db.drafts.update(id, { topic });
  });
}

/** What a decision in „Prüfen“ changed. */
export interface Decision {
  draft: DraftCard;
  /** The card it was a suggestion for, as it was before. */
  old?: Card;
  /** The card that resulted; none if the draft was discarded. */
  card?: Card;
}

export async function undoDecision({ draft, old, card }: Decision): Promise<void> {
  await db.transaction('rw', [db.cards, db.drafts], async () => {
    if (card && card.id !== old?.id) await db.cards.delete(card.id);
    if (old) await db.cards.put(old);
    await db.drafts.put(draft);
  });
}

export async function discardDraft(id: string): Promise<void> {
  await db.drafts.delete(id);
}

/**
 * Waiting suggestions that can go without losing anything: they would change a card that is still
 * there. `begun`: parts of a split card of which one was already taken. The old card is suspended by
 * then, so dropping the other parts would lose what they ask.
 */
export async function openSuggestions(deckId?: string): Promise<{ ids: string[]; begun: number }> {
  return db.transaction('r', [db.cards, db.drafts], async () => {
    const drafts = (await db.drafts.toArray()).filter((d) => d.revises && (!deckId || d.deckId === deckId));
    const cards = await db.cards.bulkGet(drafts.map((d) => d.revises!));
    // Without its old card a suggestion is simply a new card (see „Prüfen“).
    const about = drafts.flatMap((d, i) => (cards[i] ? [{ d, old: cards[i] }] : []));
    const notes = [...new Set(about.filter(({ d, old }) => d.split && old.suspended).map(({ old }) => noteKey(old)))];
    const parts = (await db.cards.toArray()).filter((c) => c.noteId && notes.includes(c.noteId) && !c.ankiKey);
    const begun = about.filter(
      ({ d, old }) => d.split && old.suspended && parts.some((p) => p.id !== old.id && p.noteId === noteKey(old) && p.createdAt >= old.createdAt),
    );
    return { ids: about.filter((x) => !begun.includes(x)).map(({ d }) => d.id), begun: begun.length };
  });
}

/** Drops them all at once; the cards stay as they are. Never the other way round: taking over needs a look at each (§6.4). */
export async function discardSuggestions(deckId?: string): Promise<void> {
  await db.transaction('rw', [db.cards, db.drafts], async () => {
    await db.drafts.bulkDelete((await openSuggestions(deckId)).ids);
  });
}
