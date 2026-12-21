import type { Card as FsrsCard, ReviewLog as FsrsReviewLog } from 'ts-fsrs';

export type { FsrsCard, FsrsReviewLog };

export type Weight = 1 | 2 | 3;
export type DeckKind = 'theorie' | 'mint';

export interface Deck {
  id: string;
  name: string;
  kind: DeckKind;
  /** ISO date `YYYY-MM-DD` */
  examDate?: string;
}

export interface CardSource {
  doc: string;
  page?: number;
}

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  explanation?: string;
  source?: CardSource;
  /** Thema aus dem Import – für „3 Karten desselben Themas am Stück“ (§3.6). */
  topic?: string;
  weight: Weight;
  fsrs: FsrsCard;
  suspended: boolean;
  createdAt: Date;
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
  dailyMinutes: number;
  geminiApiKey?: string;
  lastActiveAt?: Date;
  lastBackupAt?: Date;
}

/** Minimal shape the core needs – keeps core functions easy to test. */
export type SchedCard = Pick<Card, 'id' | 'weight' | 'fsrs' | 'suspended' | 'createdAt' | 'topic'>;
