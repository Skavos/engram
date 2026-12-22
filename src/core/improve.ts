import { surplusCards } from './duplicates';
import { contentChanged, lapsesSinceBaseline } from './leech';
import type { Card, CardSource, CardType, Weight } from './types';

/**
 * „Karten verbessern“: cards go to a language model and come back as suggestions, which are checked
 * one by one like every AI card (§4). Each card travels with a short id, so an answer finds its card
 * again even if the app was reloaded in between.
 */

/** Far more than a usual deck; beyond this a chat no longer takes the prompt in one go. */
export const MAX_CARDS = 300;

const PICTURE = /!\[[^\]]*\]\(/;

/** The model cannot see pictures, so those cards stay out; suspended ones are not learned anyway. */
export function canImprove(c: Pick<Card, 'front' | 'back' | 'steps' | 'suspended'>): boolean {
  return !c.suspended && ![c.front, c.back, ...(c.steps ?? [])].some((t) => PICTURE.test(t));
}

type Difficulty = Pick<Card, 'fsrs' | 'suspended' | 'lapseBaseline'>;

/** Hardest first: most often forgotten since the last edit, then FSRS' own difficulty. */
export function hardestFirst<C extends Difficulty>(cards: readonly C[]): C[] {
  return [...cards].sort((a, b) => lapsesSinceBaseline(b) - lapsesSinceBaseline(a) || b.fsrs.difficulty - a.fsrs.difficulty);
}

/** What goes into the prompt: each card once, and none whose last suggestion still waits to be checked. */
export function cardsToImprove<C extends Card>(cards: readonly C[], waiting: ReadonlySet<string>): C[] {
  const double = new Set(surplusCards(cards).map((c) => c.id));
  return hardestFirst(cards.filter((c) => canImprove(c) && !waiting.has(c.id) && !double.has(c.id)));
}

const SHORT = 8;

/** The beginning of the real id: short enough for a model to copy without mistakes. */
export function shortId(id: string): string {
  return id.slice(0, SHORT);
}

export function findCard<C extends Pick<Card, 'id' | 'deckId'>>(short: string | undefined, cards: readonly C[], deckId: string): C | undefined {
  if (!short) return undefined;
  // A model numbering its cards 1, 2, 3 on its own must never hit one.
  const hits = cards.filter((c) => c.id === short || (short.length >= SHORT && c.id.startsWith(short)));
  if (hits.length <= 1) return hits[0];
  const own = hits.filter((c) => c.deckId === deckId);
  return own.length === 1 ? own[0] : undefined;
}

type Exported = Pick<Card, 'id' | 'front' | 'back' | 'cardType' | 'steps' | 'fsrs' | 'suspended' | 'lapseBaseline'>;

/** Forgotten at least this often … */
export const OFTEN = 3;
/** … and in at least this share of the reviews: at the goal of 90 % a card is forgotten in 10 % of them anyway. */
export const OFTEN_SHARE = 0.15;

/** Only these count as difficult for the model. Decided here, because it would treat any single lapse as a reason. */
export function oftenForgotten(c: Difficulty): boolean {
  const lapses = lapsesSinceBaseline(c);
  return lapses >= OFTEN && lapses >= c.fsrs.reps * OFTEN_SHARE;
}

/** How many cards may change: few enough to check, and room for every difficult one up to 25. */
export function changeLimit(cards: readonly Difficulty[]): number {
  return Math.min(25, cards.length, Math.max(5, Math.ceil(cards.length / 5), cards.filter(oftenForgotten).length));
}

export function improvePrompt(deckName: string, cards: readonly Exported[]): string {
  const rows = cards.map((c) =>
    JSON.stringify({
      id: shortId(c.id),
      front: c.front,
      back: c.back,
      ...(c.cardType && c.cardType !== 'basic' ? { type: c.cardType } : {}),
      ...(c.steps ? { steps: c.steps } : {}),
      ...(oftenForgotten(c) ? { vergessen: lapsesSinceBaseline(c) } : {}),
    }),
  );
  const difficult = cards.some(oftenForgotten);
  const limit = changeLimit(cards);
  const unclear = 'sie fachlich falsch ist oder ihre Frage unklar oder mit einer anderen verwechselbar ist';
  const rules = [
    `Ändere so wenig wie möglich, insgesamt höchstens ${limit === 1 ? '1 Karte' : `${limit} Karten`}. Im Zweifel lässt du eine Karte weg: Ich prüfe jede einzeln.`,
    ...(difficult
      ? [
          `Ändere eine Karte nur, wenn ${unclear}, oder wenn sie "vergessen" enthält und das an der Karte liegen kann.`,
          `"vergessen" sagt, wie oft ich die Karte vergessen habe. Es steht nur bei Karten, bei denen das mindestens ${OFTEN}-mal und bei mindestens ${Math.round(OFTEN_SHARE * 100)} % der Wiederholungen passiert ist. Es zählt auch Fehler aus der Anfangszeit, eine hohe Zahl allein ist kein Grund.`,
        ]
      : [`Ändere eine Karte nur, wenn ${unclear}.`]),
    'Teile nur auf, wenn eine Karte wirklich verschiedene Dinge abfragt: höchstens 3 Teile, jeder mit derselben "id". Zusammengehörige Aufzählungen, Gegenüberstellungen und Klausurfragen („Schildern Sie …“) bleiben ganz.',
    'Definitionen bleiben Wort für Wort, wie sie sind. Du darfst nur Beispiele oder Zusätze abtrennen. Vermutest du dort einen Fehler, ändere den Wortlaut nicht, sondern gib die Karte mit "(prüfen)" am Ende der Frage zurück und nenne den Verdacht in "why".',
    'Andere fachliche Fehler korrigierst du und nennst sie in "why".',
    'Beim Aufteilen geht kein Inhalt verloren, und nichts wird dazuerfunden.',
    'Für Karten, die du änderst, gilt außerdem: Die Frage ist eindeutig, ohne die anderen Karten verständlich und verlangt aktives Abrufen (kein Ja/Nein, kein Multiple Choice). Bei Aufzählungen nennt sie die Anzahl. Die Antwort hat höchstens 2 Sätze, Aufzählungen, Tabellen und Definitionen ausgenommen. Formeln in LaTeX ($...$). Fehlt einer Karte nur etwas davon, ist das kein Grund, sie zu ändern.',
    'Schreib knapp und mit den Fachbegriffen der Karte, ohne ausschmückende Formulierungen.',
    ...(cards.some((c) => c.front.includes('[…]')) ? ['„**[…]**“ ist eine Lücke: Sie bleibt in der Frage stehen, "back" ist nur das Fehlende.'] : []),
    ...(cards.some((c) => c.steps || c.cardType === 'method') ? ['"type" und "steps" behältst du bei, wenn die Karte sie hat.'] : []),
  ];
  return `Verbessere meine Lernkarten aus dem Fach „${deckName}“. Sie stehen unten als JSON-Array.
Regeln:
${rules.map((r) => `- ${r}`).join('\n')}
Format: [{"id": "...", "front": "...", "back": "...", "why": "Grund in höchstens 8 Wörtern"}]
Gib nur geänderte Karten zurück. Ist nichts zu verbessern, gib [] zurück. Gib NUR das JSON aus.

Karten:
[
${rows.join(',\n')}
]`;
}

/** One entry of an answer; without a known `id` it is simply a new card. */
export interface AnswerCard {
  id?: string;
  front: string;
  back: string;
  why?: string;
  source?: CardSource;
  topic?: string;
  type?: CardType;
  steps?: string[];
  importance?: Weight;
}

export interface Suggestion {
  deckId: string;
  front: string;
  back: string;
  why?: string;
  source?: CardSource;
  topic?: string;
  type?: CardType;
  steps?: string[];
  /** The card this one changes … */
  revises?: string;
  /** … or is one of several parts of. */
  split?: boolean;
  /** … or makes superfluous: this card asks the same and stays. */
  keeps?: string;
  importance?: Weight;
}

const bare = (t: string | undefined) =>
  (t ?? '')
    .replace(/\*\*/g, '')
    .replace(/[„“”"‚‘’']/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?:]+$/, '');

/** Worth a look: more than another full stop, other quotation marks, spaces or bold type. */
export function worthChecking(before: Pick<Card, 'front' | 'back' | 'steps'>, after: Pick<Card, 'front' | 'back' | 'steps'>): boolean {
  const all = (c: Pick<Card, 'front' | 'back' | 'steps'>) => JSON.stringify([c.front, c.back, ...(c.steps ?? [])].map(bare));
  return all(before) !== all(after);
}

type Original = Pick<Card, 'id' | 'deckId' | 'front' | 'back' | 'steps' | 'cardType' | 'source' | 'topic'> & Partial<Pick<Card, 'weight'>>;

/** Sorts an answer into changed cards, parts of a split card and new cards; unchanged ones drop out. */
export function toSuggestions(items: readonly AnswerCard[], cards: readonly Original[], deckId: string): Suggestion[] {
  const found = items.map((it) => findCard(it.id, cards, deckId));
  const count = new Map<string, number>();
  for (const c of found) if (c) count.set(c.id, (count.get(c.id) ?? 0) + 1);

  const kept = new Set<string>();
  const out: Array<Suggestion | null> = items.map(({ id: _id, ...it }, i) => {
    const card = found[i];
    if (!card) return { ...it, deckId };
    const s: Suggestion = {
      ...it,
      deckId: card.deckId,
      source: card.source ?? it.source,
      topic: card.topic ?? it.topic,
      revises: card.id,
    };
    if (count.get(card.id)! > 1) {
      if (contentChanged(card, s)) return { ...s, split: true };
      kept.add(card.id);
      return null;
    }
    // A model may leave out what it did not touch.
    s.type ??= card.cardType;
    if (s.type === 'steps') s.steps ??= card.steps;
    return worthChecking(card, s) || (s.importance && card.weight && s.importance !== card.weight) ? s : null;
  });
  return out
    .filter((s): s is Suggestion => s !== null)
    .map((s) => {
      if (!s.split || !kept.has(s.revises!)) return s;
      // The card itself comes back unchanged next to additional ones: those are new, it stays.
      const { split: _split, revises: _revises, ...rest } = s;
      return rest;
    });
}
