/**
 * Worked examples with backward fading (Renkl & Atkinson): first only the last step
 * is hidden; the better the card is known, the more steps from the end are hidden –
 * until only the first step is given. CLAUDE.md §8 Phase 3 asks for "letzter Schritt
 * verdeckt"; fading further is the agreed psychology-first extension (§10).
 */
export const FADE_EVERY_REVIEWS = 2;

export function hiddenStepCount(totalSteps: number, successfulReviews: number): number {
  if (totalSteps < 2) return 0;
  const hidden = 1 + Math.floor(Math.max(0, successfulReviews) / FADE_EVERY_REVIEWS);
  return Math.min(totalSteps - 1, hidden);
}

export function splitSteps(steps: readonly string[], successfulReviews: number): { shown: string[]; hidden: string[] } {
  const h = hiddenStepCount(steps.length, successfulReviews);
  return { shown: steps.slice(0, steps.length - h), hidden: steps.slice(steps.length - h) };
}
