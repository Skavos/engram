import type { Weight } from '../core/types';

/** One wording for weights everywhere (Prüfen, Editor, Kartenliste). */
export const WEIGHT_LABEL: Record<Weight, string> = {
  1: 'Normal',
  2: 'Wichtig',
  3: 'Sehr wichtig',
};

export const WEIGHT_HINT = 'Wichtigere Karten kommen früher und öfter dran – vor allem kurz vor dem Test.';
