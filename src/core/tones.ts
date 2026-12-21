import type { Deck } from './types';

/** Every deck has its own card colour, like the dividers in a card index box. Never a judgement. */
export const TONES = ['orange', 'sky', 'lime', 'rose', 'mint', 'lilac'] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABEL: Record<Tone, string> = {
  orange: 'Orange',
  sky: 'Blau',
  lime: 'Gelbgrün',
  rose: 'Rosa',
  mint: 'Grün',
  lilac: 'Flieder',
};

/** The least used colour so far, in fixed order – six decks, six colours. */
export function nextTone(decks: ReadonlyArray<Pick<Deck, 'tone'>>): Tone {
  const used = (t: Tone) => decks.filter((d) => d.tone === t).length;
  return TONES.reduce((best, t) => (used(t) < used(best) ? t : best), TONES[0]);
}

export const toneOf = (d: Pick<Deck, 'tone'>): Tone => d.tone ?? TONES[0];
