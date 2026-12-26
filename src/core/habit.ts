/**
 * Implementation intention (Gollwitzer & Sheeran 2006): tie the sprint to a moment of the day
 * („Wenn X, dann eine Runde“). The situation becomes the trigger – no reminder needed.
 */
export const CUE_PRESETS = ['Nach dem Frühstück', 'In der Bahn', 'Nach der Vorlesung', 'Abends'] as const;

export const CUE_MAX_LENGTH = 60;

/** Trimmed, first letter upper-case, no trailing punctuation; undefined for empty input. */
export function normalizeCue(text: string | undefined): string | undefined {
  const t = (text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.,;:!?→-]+$/u, '')
    .slice(0, CUE_MAX_LENGTH)
    .trim();
  if (!t) return undefined;
  return t.charAt(0).toLocaleUpperCase('de-DE') + t.slice(1);
}

/** Words that begin a moment and are no nouns: only these may lose their capital inside a line. */
const SMALL = /^(ab|abends|am|an|auf|bei|beim|bevor|direkt|früh|gegen|gleich|im|in|mittags|morgens|nach|nachdem|nachmittags|nachts|sobald|sonntags|samstags|spät|um|vor|vormittags|wenn|während|zu|zum|zur|zwischen)(?=\s|$)/iu;

/** „In der Bahn, sonst nach dem Frühstück“: the second moment is for days without the first one. */
export function planMoments(cue: string, other?: string): string {
  if (!other || other === cue) return cue;
  return `${cue}, sonst ${other.replace(SMALL, (w) => w.toLocaleLowerCase('de-DE'))}`;
}

/** The plan as one line: works for any phrase the user types („Nach dem Training: eine Runde“). */
export function planLine(cue: string, other?: string): string {
  const moments = planMoments(cue, other);
  // Two moments fill the line, and the headline above already says what to do.
  return moments === cue ? `${cue}: eine Runde` : moments;
}

/**
 * Ask once – right after the first finished session, when it just went well – and never again;
 * it can be set or changed in the settings any time.
 */
export function shouldAskForCue(s: { studyCue?: string; studyCueAsked?: boolean }): boolean {
  return !s.studyCue && !s.studyCueAsked;
}
