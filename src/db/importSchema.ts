import { z } from 'zod';

/** §4 prompt template – shown with a copy button on „Karten importieren“. */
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

export function importPrompt(deckKind: 'theorie' | 'mint' | undefined): string {
  return deckKind === 'mint' ? `${IMPORT_PROMPT}\n${MINT_PROMPT_ADDON}` : IMPORT_PROMPT;
}

const text = (label: string) =>
  z.string({ error: `„${label}“ fehlt oder ist kein Text.` }).trim().min(1, `„${label}“ ist leer.`);

const pageSchema = z
  .union([z.number(), z.string().regex(/^\s*\d+\s*$/)])
  .transform((v) => Number(v))
  .pipe(z.number().int().positive());

export const importCardSchema = z.object({
  /** Only in answers to „Karten verbessern“ (core/improve). */
  id: z.union([z.string().trim(), z.number().transform(String)]).optional().catch(undefined),
  why: z.string().trim().min(1).optional().catch(undefined),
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
export type ParseResult = { ok: true; cards: ImportCard[]; cut?: true } | { ok: false; errors: string[] };

/** Strips ```json fences and chatter around the array. */
function extractJson(raw: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const body = fenced?.[1] ?? raw;
  const start = body.indexOf('[');
  const end = body.lastIndexOf(']');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body.trim();
}

/** Every complete top-level `{…}` that is a card, braces inside texts (LaTeX) respected. */
function completeObjects(raw: string): unknown[] {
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
        if (o && typeof o === 'object' && 'front' in o) out.push(o);
      } catch {
        return []; // broken inside, not just cut off: better say so than lose a card silently
      }
    }
  }
  return out;
}

/** `allowEmpty`: an answer to „Karten verbessern“ may say that nothing needs to change. */
export function parseImport(raw: string, { allowEmpty = false } = {}): ParseResult {
  if (!raw.trim()) return { ok: false, errors: ['Bitte füge zuerst das JSON aus dem Chat ein.'] };
  let data: unknown;
  let cut = false;
  try {
    data = JSON.parse(extractJson(raw));
  } catch {
    // Long answers can break off, and „weiter“ then starts in the middle: keep every complete card.
    const whole = completeObjects(raw);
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
    return { ok: false, errors: ['Erwartet wird eine Liste von Karten: [ {…}, {…} ].'] };
  }
  if (data.length === 0 && !allowEmpty) return { ok: false, errors: ['In der Liste sind keine Karten.'] };

  const cards: ImportCard[] = [];
  const errors: string[] = [];
  data.forEach((item, i) => {
    const r = importCardSchema.safeParse(item);
    if (r.success) cards.push(r.data);
    else errors.push(`Karte ${i + 1}: ${r.error.issues.map((x) => x.message).join(' ')}`);
  });
  return errors.length ? { ok: false, errors } : { ok: true, cards, ...(cut ? { cut } : {}) };
}
