import { z } from 'zod';
import type { CheckEntry } from '../core/check';
import { IMPORTANCE_RULES, knownCards, MATERIAL_RULES, topicRules } from '../core/material';
import { knownTopics, type TopicAnswer } from '../core/topics';

/** §4 prompt template – shown with a copy button on „Aus Skript oder Folien“. */
export const IMPORT_PROMPT = `Erstelle aus dem angehängten Material Lernkarten als JSON-Array.
Format: [{"front": "...", "back": "...", "source": {"doc": "Dateiname", "page": 12}, "topic": "..."}]
Regeln: eine Idee pro Karte; Frage verlangt aktives Abrufen (kein Ja/Nein, kein Multiple Choice);
Antwort max. 2 Sätze; Formeln in LaTeX ($...$); immer Seitenzahl angeben;
bei Mathe: statt konkreter Zahlenaufgaben lieber „Welches Verfahren passt, wenn …?“ und Definitionen/Sätze.
Gib NUR das JSON aus.`;

/**
 * Phase 3 add-on for Mathe/Informatik decks: two more card types.
 * Appended to IMPORT_PROMPT (which stays unchanged).
 */
export const MINT_PROMPT_ADDON = `
Zusätzlich zwei weitere Kartentypen (für Mathe/Informatik), gemischt mit den normalen Karten:
1. „Methode erkennen“ (etwa ein Drittel der Karten): {"type": "method", "front": "<kurze Aufgabenbeschreibung ohne Rechnung>", "back": "<passendes Verfahren> – <warum, 1 Satz>", "source": {...}, "topic": "..."}
2. „Lösungsweg“ (einige wenige, nur wo das Material einen Rechenweg zeigt): {"type": "steps", "front": "<Aufgabe>", "steps": ["Schritt 1", "Schritt 2", "…", "letzter Schritt"], "back": "<Kernidee in 1 Satz>", "source": {...}, "topic": "..."}
   3–6 Schritte, jeder Schritt eine Zeile mit LaTeX ($...$).`;

/** What a script does not say by itself: what counts, how topics are called, how important a card is, what is there already. */
export function importPrompt(deckKind: 'theorie' | 'mint' | undefined, have: ReadonlyArray<{ front: string; topic?: string }> = [], deckName?: string): string {
  const known = knownCards(have);
  return `${IMPORT_PROMPT}${deckKind === 'mint' ? `\n${MINT_PROMPT_ADDON}` : ''}${deckName ? `\n\nFach: ${deckName}` : ''}

${MATERIAL_RULES}

Außerdem:
- Geh den Prüfungsstoff Abschnitt für Abschnitt bis zum Ende durch und lass nichts davon aus. Jeder Inhalt bekommt genau eine Karte.
- Jede Karte bekommt zusätzlich "importance" (1, 2 oder 3) und, wo nötig, "why".
${topicRules(knownTopics(have))}
${IMPORTANCE_RULES}${known && `\n\n${known}`}`;
}

const text = (label: string) =>
  z.string({ error: `„${label}“ fehlt oder ist kein Text.` }).trim().min(1, `„${label}“ ist leer.`);

const pageSchema = z
  .union([z.number(), z.string().regex(/^\s*\d+\s*$/)])
  .transform((v) => Number(v))
  .pipe(z.number().int().positive());

const reason = z.string().trim().min(1).optional().catch(undefined);
const importance = z
  .union([z.number(), z.string().regex(/^[123]$/).transform(Number)])
  .pipe(z.union([z.literal(1), z.literal(2), z.literal(3)]));

export const importCardSchema = z.object({
  /** Only in answers to „Karten verbessern“ (core/improve). */
  id: z.union([z.string().trim(), z.number().transform(String)]).optional().catch(undefined),
  why: reason,
  importance: importance.optional().catch(undefined),
  front: text('front'),
  back: text('back'),
  source: z
    .object({
      doc: text('source.doc'),
      page: pageSchema.optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  topic: z.string().trim().min(1).optional().catch(undefined),
  type: z.enum(['basic', 'method', 'steps']).optional().catch(undefined),
  steps: z.array(z.string().trim().min(1)).optional().catch(undefined),
}).superRefine((c, ctx) => {
  if (c.type === 'steps' && (!c.steps || c.steps.length < 2)) {
    ctx.addIssue({ code: 'custom', message: 'Eine Lösungsweg-Karte braucht mindestens 2 Schritte in „steps“.' });
  }
});

export type ImportCard = z.infer<typeof importCardSchema>;

/** `cut`: the answer broke off in the middle; `cards` are the complete ones before that. */
export type ParseResult<T = ImportCard> = { ok: true; cards: T[]; cut?: true } | { ok: false; errors: string[] };

/** Strips ```json fences and chatter around the array. */
function extractJson(raw: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const body = fenced?.[1] ?? raw;
  const start = body.indexOf('[');
  const end = body.lastIndexOf(']');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body.trim();
}

/** Every complete top-level `{…}` that is an entry, braces inside texts (LaTeX) respected. */
function completeObjects(raw: string, isEntry: (o: object) => boolean): unknown[] {
  const out: unknown[] = [];
  let depth = 0;
  let start = -1;
  let quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (depth > 0 && quoted) {
      if (ch === '\\') i++;
      else if (ch === '"') quoted = false;
    } else if (depth > 0 && ch === '"') quoted = true;
    else if (ch === '{') {
      if (depth++ === 0) start = i;
    } else if (ch === '}' && depth > 0 && --depth === 0) {
      try {
        const o: unknown = JSON.parse(raw.slice(start, i + 1));
        if (o && typeof o === 'object' && isEntry(o)) out.push(o);
      } catch {
        return []; // broken inside, not just cut off: better say so than lose a card silently
      }
    }
  }
  return out;
}

interface ParseOptions<T> {
  schema: z.ZodType<T>;
  /** Tells an entry from other braces when the answer broke off. */
  isEntry: (o: object) => boolean;
  /** How an entry is called in messages. */
  noun: string;
  allowEmpty?: boolean;
}

function parseList<T>(raw: string, { schema, isEntry, noun, allowEmpty }: ParseOptions<T>): ParseResult<T> {
  if (!raw.trim()) return { ok: false, errors: ['Bitte füge zuerst das JSON aus dem Chat ein.'] };
  let data: unknown;
  let cut = false;
  try {
    data = JSON.parse(extractJson(raw));
  } catch {
    // Long answers can break off, and „weiter“ then starts in the middle: keep every complete entry.
    const whole = completeObjects(raw, isEntry);
    if (!whole.length) {
      return {
        ok: false,
        errors: ['Das ist noch kein gültiges JSON. Am besten das Ergebnis aus dem Chat komplett kopieren, von [ bis ].'],
      };
    }
    data = whole;
    cut = !/\]\s*(```[\s\S]*)?$/.test(raw);
  }
  if (!Array.isArray(data)) {
    return { ok: false, errors: [`Erwartet wird eine Liste: [ {…}, {…} ].`] };
  }
  if (data.length === 0 && !allowEmpty) return { ok: false, errors: ['In der Liste sind keine Karten.'] };

  const cards: T[] = [];
  const errors: string[] = [];
  data.forEach((item, i) => {
    const r = schema.safeParse(item);
    if (r.success) cards.push(r.data);
    else errors.push(`${noun} ${i + 1}: ${r.error.issues.map((x) => x.message).join(' ')}`);
  });
  return errors.length ? { ok: false, errors } : { ok: true, cards, ...(cut ? { cut } : {}) };
}

/** `allowEmpty`: an answer to „Karten verbessern“ may say that nothing needs to change. */
export function parseImport(raw: string, { allowEmpty = false } = {}): ParseResult {
  // Easily mixed up after a while in the chat; „front fehlt“ would not help.
  if (/"overview"\s*:/.test(raw)) return { ok: false, errors: ['Das ist die Antwort auf „Fehlende Karten finden“. Füg sie dort ein.'] };
  return parseList(raw, { schema: importCardSchema, isEntry: (o) => 'front' in o, noun: 'Karte', allowEmpty });
}

/* ---------- „Fehlende Karten finden“ and „Themen aufräumen“ ---------- */

const overviewSchema = z.object({
  overview: z.array(
    z.object({
      topic: text('topic'),
      state: z.string().transform((s) => (/^gut|vollst/i.test(s.trim()) ? 'gut' : /^fehl/i.test(s.trim()) ? 'fehlt' : 'teilweise') as 'gut' | 'teilweise' | 'fehlt'),
      missing: reason,
    }),
  ),
  read: z.array(z.string().trim().min(1)).catch([]),
});
const idText = z.union([z.string().trim().min(1), z.number().transform(String)]);
const remarkSchemas = {
  same: z.object({ id: idText, same: idText, why: reason }),
  importance: z.object({ id: idText, importance, why: reason }),
};

const checkSchema = z.unknown().transform((o, ctx): CheckEntry => {
  const has = (k: string) => !!o && typeof o === 'object' && k in o;
  const schema = has('overview') ? overviewSchema : has('same') ? remarkSchemas.same : has('front') || !has('importance') ? importCardSchema : remarkSchemas.importance;
  const r = schema.safeParse(o);
  if (r.success) return r.data;
  ctx.addIssue({ code: 'custom', message: r.error.issues.map((x) => x.message).join(' ') });
  return z.NEVER;
});

export const parseCheck = (raw: string): ParseResult<CheckEntry> =>
  parseList(raw, { schema: checkSchema, isEntry: (o) => 'overview' in o || 'front' in o || 'id' in o, noun: 'Eintrag' });

const topicSchema = z.object({ topic: text('topic'), cards: z.array(idText) });

export const parseTopics = (raw: string): ParseResult<TopicAnswer> =>
  parseList(raw, { schema: topicSchema, isEntry: (o) => 'topic' in o && 'cards' in o, noun: 'Thema' });
