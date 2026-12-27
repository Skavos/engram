import type { Card as FsrsCard, ReviewLog as FsrsReviewLog } from 'ts-fsrs';

import type { Tone } from './tones';

export type { FsrsCard, FsrsReviewLog };

export type Weight = 1 | 2 | 3;
export type DeckKind = 'theorie' | 'mint';

export interface Deck {
  id: string;
  name: string;
  kind: DeckKind;
  /** ISO date `YYYY-MM-DD` */
  examDate?: string;
  /** Answer to the one-time question about the exam, when there is no date (yet). */
  examStatus?: 'unknown' | 'none';
  /** Colour of its divider in the card box (core/tones). */
  tone?: Tone;
}

export interface CardSource {
  doc: string;
  page?: number;
}

/**
 * Phase 3 card types:
 * - basic: question → answer
 * - method: „Methode erkennen“ – a task, the answer is the fitting method (MINT)
 * - steps: worked example – solution steps, the last ones are hidden (backward fading)
 */
export type CardType = 'basic' | 'method' | 'steps';

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  explanation?: string;
  source?: CardSource;
  /** Thema aus dem Import – für „3 Karten desselben Themas am Stück“ (§3.6). */
  topic?: string;
  /** Missing = 'basic'. */
  cardType?: CardType;
  /** Solution steps for 'steps' cards (all of them, including the hidden ones). */
  steps?: string[];
  weight: Weight;
  fsrs: FsrsCard;
  suspended: boolean;
  createdAt: Date;
  /** fsrs.lapses when the card was last edited or confirmed („Passt so“) – see core/leech. */
  lapseBaseline?: number;
  /** … and when: answers before that belong to the old wording (core/why). */
  freshSince?: Date;
  /** Shared by cards made from one sentence or picture – see core/siblings. */
  noteId?: string;
  /** `guid#ord` of the Anki card it came from – a second import updates instead of duplicating. */
  ankiKey?: string;
  /** Fingerprint of the text as last imported from Anki – own edits here survive a re-import. */
  ankiHash?: string;
}

/** ts-fsrs ReviewLog + Zuordnung zu Karte/Session. */
export interface ReviewLogEntry extends FsrsReviewLog {
  id?: number;
  cardId: string;
  deckId: string;
  sessionId: string;
  /** Zeit von Kartenanzeige bis Bewertung – Grundlage für „Karten pro Minute“. */
  durationMs?: number;
}

export interface Settings {
  /** Everything due comes every day, at most this many cards. */
  maxCards: number;
  /** Until December 2026 a day was measured in minutes. Kept for older backups, no longer read. */
  maxMinutes?: number;
  dailyMinutes: number;
  geminiApiKey?: string;
  lastActiveAt?: Date;
  lastBackupAt?: Date;
  /** Gemini model id chosen from the key's model list (Phase 3). */
  geminiModel?: string;
  /** Own FSRS parameters (e.g. optimised in Anki); default parameters when absent. */
  fsrsWeights?: number[];
  /** Where fsrsWeights came from: pasted from Anki or fitted here automatically. */
  fsrsSource?: 'anki' | 'auto';
  /** Automatic re-fitting (see core/optimize). */
  fsrsOptimizedAt?: Date;
  fsrsOptimizedReviews?: number;
  fsrsOptimizeTriedAt?: Date;
  /** Whether the last fit beat the parameters in use (and replaced them). */
  fsrsOptimizeAdopted?: boolean;
  /** Show „Mühsam gewusst“ / „Sofort gewusst“ besides the two main grades (Erweitert; default off). */
  fineGrades?: boolean;
  /** Wenn-dann-Plan: the moment of the day the sprint belongs to (core/habit). */
  studyCue?: string;
  /** … and the moment for days without it, e.g. in the holidays. */
  studyCueElse?: string;
  /** The plan was offered once (asked only once, see core/habit). */
  studyCueAsked?: boolean;
}

/** Minimal shape the core needs – keeps core functions easy to test. */
export type SchedCard = Pick<Card, 'id' | 'weight' | 'fsrs' | 'suspended' | 'createdAt' | 'topic' | 'noteId' | 'ankiKey'>;
