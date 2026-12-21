/**
 * Implementation intention (Gollwitzer & Sheeran 2006): tie the sprint to a moment of the day
 * („Wenn X, dann ein Sprint“). The situation becomes the trigger – no reminder needed.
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

/** The plan as one line: works for any phrase the user types („Nach dem Training → ein Sprint“). */
export function planLine(cue: string): string {
  return `${cue} → ein Sprint`;
}

/**
 * Ask once – right after the first finished session, when it just went well – and never again;
 * it can be set or changed in the settings any time.
 */
export function shouldAskForCue(s: { studyCue?: string; studyCueAsked?: boolean }): boolean {
  return !s.studyCue && !s.studyCueAsked;
}
