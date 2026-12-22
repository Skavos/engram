import Dexie, { type EntityTable } from 'dexie';
import type { Card, CardSource, CardType, Deck, ReviewLogEntry, Settings, Weight } from '../core/types';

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
  /** Suggested new version of this card (core/improve) … */
  revises?: string;
  /** … or one of several parts of it. */
  split?: boolean;
  /** … or reason to pause it, because this card (shown here) asks the same. */
  keeps?: string;
  /** Suggested importance; the learner decides. */
  weight?: Weight;
  /** The model's reason for the change or the importance. */
  why?: string;
  importedAt: Date;
}

/** An image a card shows (from an Anki import), referenced in the text as `![](<name>)`. */
export interface MediaRow {
  name: string;
  type: string;
  bytes: Uint8Array;
}

export interface SettingsRow extends Settings {
  key: 'settings';
}

/**
 * Schema history – migrations are additive only (§7: never destructive).
 * v1: initial schema.
 * v2: media (images from Anki imports).
 */
export class EngramDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>;
  cards!: EntityTable<Card, 'id'>;
  reviewLogs!: EntityTable<ReviewLogEntry, 'id'>;
  drafts!: EntityTable<DraftCard, 'id'>;
  settings!: EntityTable<SettingsRow, 'key'>;
  media!: EntityTable<MediaRow, 'name'>;

  constructor(name = 'engram') {
    // An answer counts as saved once it is on the disk, not just handed to Android (Chrome's default).
    super(name, { chromeTransactionDurability: 'strict' });
    this.version(1).stores({
      decks: 'id, name',
      cards: 'id, deckId, createdAt',
      reviewLogs: '++id, cardId, deckId, sessionId, review',
      drafts: 'id, deckId, importedAt',
      settings: 'key',
    });
    this.version(2).stores({ media: 'name' });
  }
}

export const db = new EngramDB();
