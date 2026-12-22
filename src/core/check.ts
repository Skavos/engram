import { findCard, shortId, type AnswerCard, type Suggestion } from './improve';
import { IMPORTANCE_RULES, MATERIAL_RULES, topicRules } from './material';
import { topicName, withoutPictures } from './topics';
import type { Card, DeckKind, Weight } from './types';

/**
 * „Fehlende Karten finden“: the material and all cards of a deck go to a language model, which says what is
 * missing, double or wrong. Everything it suggests is checked one by one like any AI card (§6.4).
 */

/** More new cards at once are no longer checked with care; the overview still names every gap. */
export const MAX_MISSING = 30;
/** Beyond this the answers are shortened, or the prompt gets too long for a chat. */
const FULL_TEXT = 400;

type Known = Pick<Card, 'id' | 'front' | 'back' | 'topic' | 'weight' | 'suspended' | 'steps'>;
type Waiting = { front: string; back: string; topic?: string };

export function checkPrompt(deck: { name: string; kind: DeckKind }, cards: readonly Known[], waiting: readonly Waiting[], topics: readonly string[]): string {
  const short = cards.length + waiting.length > FULL_TEXT;
  const text = (t: string) => {
    const plain = withoutPictures(t);
    return short && plain.length > 120 ? `${plain.slice(0, 120)}…` : plain;
  };
  // Suspended cards, those with pictures and those still waiting count too: they are no gaps.
  const rows = [
    ...cards.map((c) =>
      JSON.stringify({
        id: shortId(c.id),
        front: text(c.front),
        back: text(c.back),
        ...(c.steps ? { steps: c.steps } : {}),
        ...(c.topic ? { topic: topicName(c.topic) } : {}),
        importance: c.weight,
        ...(c.suspended ? { pausiert: true } : {}),
      }),
    ),
    ...waiting.map((d) => JSON.stringify({ front: text(d.front), back: text(d.back), ...(d.topic ? { topic: topicName(d.topic) } : {}) })),
  ];
  const mint = deck.kind === 'mint';
  return `Prüfe, ob meine Lernkarten im Fach „${deck.name}“ den Prüfungsstoff aus dem angehängten Material abdecken. Die Karten stehen unten als JSON-Array.

${MATERIAL_RULES}
- Das Material kann nur ein Teil des Fachs sein. Karten zu anderem Stoff lässt du unbeachtet.

Vorgehen:
1. Sammle für dich den Prüfungsstoff, Abschnitt für Abschnitt, bis zum Ende des Materials.
2. Suche zu jedem Punkt eine Karte, die ihn abfragt. Es zählt der Inhalt, nicht der Wortlaut. Kommt ein Punkt nur am Rand einer anderen Karte vor, ist er nicht abgedeckt.
3. Melde nur echte Lücken. Im Zweifel ist ein Punkt abgedeckt.

Die Antwort ist ein JSON-Array. Der erste Eintrag ist immer der Überblick:
{"overview": [{"topic": "...", "state": "gut", "missing": ""}], "read": ["Folien.pdf, S. 1-64"]}
- "overview" nennt jedes Thema des Materials. "state" ist "gut", "teilweise" oder "fehlt"; "missing" sagt bei den letzten beiden in höchstens 12 Wörtern, was fehlt.
- "read" nennt jede Datei mit den Seiten, die du wirklich gelesen hast. Konntest du etwas nicht lesen, schreib es dazu.

Danach folgen, falls nötig:
- Fehlende Karte: {"front": "...", "back": "...", "source": {"doc": "Dateiname", "page": 12}, "topic": "...", "importance": 1}
- Zwei Karten, die dasselbe abfragen: {"id": "...", "same": "id der anderen"}
- Fachlich falsche Karte, berichtigt: {"id": "...", "front": "...", "back": "...", "why": "was falsch war, höchstens 8 Wörter"}
- Karte, deren Wichtigkeit deutlich danebenliegt: {"id": "...", "importance": 3, "why": "..."}

Regeln für die Einträge:
- Höchstens ${MAX_MISSING} fehlende Karten, die wichtigsten zuerst. Fehlt mehr, steht es im Überblick.
- Eine Idee pro Karte; die Frage verlangt aktives Abrufen (kein Ja/Nein, kein Multiple Choice) und ist ohne die anderen Karten verständlich. Antwort max. 2 Sätze; Formeln in LaTeX ($...$); immer die Quelle mit Seite.
- Nur, was im Material steht, nichts aus deinem eigenen Wissen.${mint ? '\n- Bei Aufgaben lieber „Welches Verfahren passt, wenn …?“ als konkrete Zahlen.' : ''}
${topicRules(topics)}
${IMPORTANCE_RULES}
- Verschiedene Seiten desselben Themas sind nicht doppelt, auch Umkehrungen (Begriff und Definition) nicht.
- Karten mit "pausiert" oder ohne "id" zählen als abgedeckt, änderst du aber nicht. „[Bild]“ steht für ein Bild, das du nicht siehst.${short ? ' „…“ am Ende heißt gekürzt, das ist kein Fehler.' : ''}
Gib NUR das JSON aus.

Karten:
[
${rows.join(',\n')}
]`;
}

export type Coverage = 'gut' | 'teilweise' | 'fehlt';
export interface Overview {
  topics: Array<{ topic: string; state: Coverage; missing?: string }>;
  /** What the model says it read – shows a file that was cut off. */
  read: string[];
}

/** One entry of an answer: the overview, a card, or a remark about cards that exist. */
export type CheckEntry =
  | { overview: Overview['topics']; read: string[] }
  | { id: string; same: string; why?: string }
  | { id: string; importance: Weight; why?: string }
  | AnswerCard;

type Existing = Pick<Card, 'id' | 'deckId' | 'front' | 'back' | 'steps' | 'cardType' | 'source' | 'topic' | 'weight' | 'suspended' | 'fsrs' | 'createdAt'>;

/**
 * Sorts an answer: `items` go the way of every answer (new and corrected cards), `remarks` are about
 * existing cards whose text stays – one of a pair is enough, or the importance is off.
 */
export function readCheck(entries: readonly CheckEntry[], cards: readonly Existing[], deckId: string): { overview: Overview | null; items: AnswerCard[]; remarks: Suggestion[] } {
  let overview = null as Overview | null;
  let items: AnswerCard[] = [];
  const doubles: Suggestion[] = [];
  const weights: Suggestion[] = [];
  const find = (id: string | undefined) => {
    const c = findCard(id, cards, deckId);
    return c && c.deckId === deckId && !c.suspended ? c : undefined;
  };
  const same = (c: Existing): Suggestion => ({
    deckId,
    front: c.front,
    back: c.back,
    source: c.source,
    topic: c.topic,
    type: c.cardType,
    steps: c.steps,
    revises: c.id,
  });
  const paired = new Set<string>();
  for (const e of entries) {
    if ('overview' in e) {
      overview = { topics: [...(overview?.topics ?? []), ...e.overview], read: [...(overview?.read ?? []), ...e.read] };
    } else if ('same' in e) {
      const a = find(e.id);
      const b = find(e.same);
      if (!a || !b || a === b || paired.has(a.id) || paired.has(b.id)) continue;
      paired.add(a.id).add(b.id);
      // As with exact doubles, the one learned furthest stays, then the older one.
      const [keep, drop] = [a, b].sort((x, y) => y.fsrs.reps - x.fsrs.reps || x.createdAt.getTime() - y.createdAt.getTime()) as [Existing, Existing];
      doubles.push({ ...same(keep), revises: drop.id, keeps: keep.id, why: e.why });
    } else if ('front' in e) {
      // Without a card behind it, an entry with an id would come in as a new one: it was a correction.
      if (!e.id || find(e.id)) items.push(e);
    } else {
      const c = find(e.id);
      if (c && e.importance !== c.weight && !weights.some((w) => w.revises === c.id)) weights.push({ ...same(c), importance: e.importance, why: e.why });
    }
  }
  const dropped = new Set(doubles.map((d) => d.revises));
  items = items.filter((it) => !it.id || !dropped.has(find(it.id)?.id));
  const corrected = new Set(items.flatMap((it) => find(it.id)?.id ?? []));
  return { overview, items, remarks: [...doubles, ...weights.filter((w) => !dropped.has(w.revises) && !corrected.has(w.revises!))] };
}
