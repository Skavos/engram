import Dexie, { type EntityTable } from 'dexie';
import type { Card, CardSource, CardType, Deck, ReviewLogEntry, Settings } from '../core/types';

/** Imported card waiting in „Prüfen“ (§4: no direct import into the active pool). */
export interface DraftCard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  source?: CardSource;
  topic?: string;
  cardType?: CardType;
  steps?: string[];
  importedAt: Date;
}

export interface SettingsRow extends Settings {
  key: 'settings';
}

/**
 * Schema history – migrations are additive only (§7: never destructive).
 * v1: initial schema.
 */
export class EngramDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  reviewLogs!: EntityTable<ReviewLogEntry, 'id'>;
  drafts!: EntityTable<DraftCard, 'id'>;
  settings!: EntityTable<SettingsRow, 'key'>;

  constructor(name = 'engram') {
    super(name);
    this.version(1).stores({
      decks: 'id, name',
      cards: 'id, deckId, createdAt',
      reviewLogs: '++id, cardId, deckId, sessionId, review',
      drafts: 'id, deckId, importedAt',
      settings: 'key',
    });
  }
}

export const db = new EngramDB();
