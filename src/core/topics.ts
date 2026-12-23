import { shortId } from './improve';
import { meanRetention } from './stats';
import type { Card } from './types';

/**
 * Topics keep a big deck readable (§10). They come from the import, from Anki or from „Themen aufräumen“;
 * a different spelling is still the same topic.
 */
export const topicKey = (t?: string): string => (t ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Anki brings „Deck · Heading“. */
export const topicName = (t: string): string => t.trim().replaceAll(' · ', ', ');

export interface TopicGroup<C> {
  /** Empty: cards without a topic. */
  key: string;
  name: string;
  cards: C[];
  /** Mean chance to recall them at the given time, new cards count as 0; null if all are suspended. */
  recall: number | null;
}

type Grouped = Pick<Card, 'topic' | 'weight' | 'fsrs' | 'suspended'>;

/** In the order the topics first appeared, which is usually that of the course; without a topic last. */
export function topicGroups<C extends Grouped>(cards: readonly C[], at: Date): TopicGroup<C>[] {
  const groups = new Map<string, { name: string; cards: C[] }>();
  for (const c of cards) {
    const key = topicKey(c.topic);
    const g = groups.get(key);
    if (g) g.cards.push(c);
    else groups.set(key, { name: topicName(c.topic ?? ''), cards: [c] });
  }
  return [...groups]
    .map(([key, g]) => ({ key, ...g, recall: meanRetention(g.cards, at, true) }))
    .sort((a, b) => Number(!a.key) - Number(!b.key));
}

/** Each topic once, in its first spelling. */
export function knownTopics(cards: ReadonlyArray<{ topic?: string }>): string[] {
  const byKey = new Map<string, string>();
  for (const c of cards) {
    const key = topicKey(c.topic);
    if (key && !byKey.has(key)) byKey.set(key, c.topic!.trim());
  }
  return [...byKey.values()];
}

/** The spelling already in use, so „heuristiken“ does not become a second topic. */
export function sameTopic(topic: string | undefined, known: readonly string[]): string | undefined {
  const key = topicKey(topic);
  if (!key) return undefined;
  const same = known.find((k) => topicKey(k) === key);
  if (same) return same;
  // „Heuristik“, „Heuristiken“ and „Framing-Effekte“, „Framing Effekt“ – only if there is no doubt which one.
  const loose = looseKey(topic!);
  const close = known.filter((k) => looseKey(k) === loose);
  return close.length === 1 ? close[0] : topic!.trim();
}

const looseKey = (t: string): string =>
  topicKey(t)
    .replaceAll('&', ' und ')
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean)
    .map((w) => (w.length > 5 ? w.replace(/(en|er|e|n|s)$/, '') : w))
    .join(' ');

/* ---------- „Themen aufräumen“ ---------- */

/** Few enough to take in at a glance, however many cards there are. */
export const enoughTopics = (cards: number): number => Math.min(10, Math.max(4, Math.round(cards / 25)));

/** A list of topics that has become as long as a list of cards, typically brought along from Anki. */
export function tooManyTopics(groups: ReadonlyArray<{ key: string; cards: readonly unknown[] }>): boolean {
  const named = groups.filter((g) => g.key);
  return named.length > 15 && named.reduce((n, g) => n + g.cards.length, 0) / named.length < 10;
}

/** A picture's file name says nothing to a model. */
export const withoutPictures = (t: string): string => t.replace(/!\[[^\]]*\]\((?:<[^>]*>|[^)]*)\)/g, '[Bild]').trim();

export function topicsPrompt(deckName: string, cards: ReadonlyArray<Pick<Card, 'id' | 'front' | 'back' | 'topic'>>): string {
  const rows = cards.map((c) =>
    JSON.stringify({
      id: shortId(c.id),
      front: withoutPictures(c.front),
      back: withoutPictures(c.back).slice(0, 160),
      ...(c.topic ? { topic: topicName(c.topic) } : {}),
    }),
  );
  const most = enoughTopics(cards.length);
  return `Ordne meine Lernkarten aus dem Fach „${deckName}“ nach Überthemen. Sie stehen unten als JSON-Array.
Regeln:
- Die Themen sind die großen Abschnitte des Fachs, wie sie in einer Gliederung stehen, keine Einzelbegriffe. Ist eine Gliederung angehängt, richte dich nach ihr.
- Insgesamt ${Math.ceil(most / 2)} bis ${most} Themen für alle ${cards.length} Karten, nie mehr als ${most}, außer ich schreibe es unten anders. 1 bis 4 Wörter je Thema.
- "topic" ist das bisherige Thema und oft zu klein. Fass zusammen, was zusammengehört. Stehen darin Ober- und Unterthema („Zelle, Aufbau“ und „Zelle, Teilung“), bleibt nur das Oberthema („Zelle“).
- „Klausur“, „Grundlagen“, „Anwendung“ oder „Fazit“ sind keine Themen. Solche Karten gehören zu dem Thema, von dem sie handeln.
- Jede Karte kommt in genau ein Thema, keine fehlt. Kein Sammelthema wie „Sonstiges“.
- Themen in der Reihenfolge, in der man sie lernen würde.
Format: [{"topic": "...", "cards": ["id", "id"]}]
Gib NUR das JSON aus.

Karten:
[
${rows.join(',\n')}
]`;
}

export interface TopicAnswer {
  topic: string;
  cards: string[];
}

export interface TopicPlan {
  topics: Array<{ name: string; ids: string[] }>;
  /** Cards the answer left out; they keep what they have. */
  missing: number;
}

export function planTopics(answer: readonly TopicAnswer[], cards: ReadonlyArray<Pick<Card, 'id'>>): TopicPlan {
  const byShort = new Map(cards.map((c) => [shortId(c.id), c.id]));
  const open = new Set(cards.map((c) => c.id));
  const topics = new Map<string, { name: string; ids: string[] }>();
  for (const a of answer) {
    const key = topicKey(a.topic);
    const ids = a.cards.flatMap((s) => {
      const id = byShort.get(s.trim());
      return id && open.delete(id) ? [id] : []; // the first topic counts
    });
    if (!key || ids.length === 0) continue;
    const t = topics.get(key);
    if (t) t.ids.push(...ids);
    else topics.set(key, { name: a.topic.trim(), ids });
  }
  return { topics: [...topics.values()], missing: open.size };
}
