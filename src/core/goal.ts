import { learningDayKey } from './time';

/** §3.4: a day is made of cards. Time is only measured and estimated, it never decides what comes. */
export const DEFAULT_CARDS_PER_MINUTE = 8;
export const MIN_SAMPLES_FOR_REAL_PACE = 30;
export const DAILY_CARDS_MIN = 20;
export const DAILY_CARDS_MAX = 300;
export const DAILY_CARDS_STEP = 10;
/** As in Anki. More adds next to nothing, and no day gets out of hand after a pause (docs/UX-PRUEFUNG.md). */
export const DEFAULT_MAX_CARDS = 200;
/** Share of the day that may be new cards (decks without exam date). */
export const NEW_SHARE_OF_DAY = 0.2;
export const MIN_NEW_PER_DAY = 5;
/** As in Anki: whoever takes on more has twice the reviews weeks later. */
export const MAX_NEW_PER_DAY = 20;

/** The day is planned in pieces of so many cards: what comes next follows from the answers so far. */
export const BLOCK_CARDS = 15;

/** The limit of a day; whoever had set one in minutes (December 2026) keeps it in proportion. */
export function dailyLimit(s: { maxCards?: number; maxMinutes?: number }): number {
  return clampDailyCards(s.maxCards ?? (s.maxMinutes ? Math.round((DEFAULT_MAX_CARDS * s.maxMinutes) / 45 / DAILY_CARDS_STEP) * DAILY_CARDS_STEP : DEFAULT_MAX_CARDS));
}

export function clampDailyCards(n: number): number {
  return Math.min(DAILY_CARDS_MAX, Math.max(DAILY_CARDS_MIN, Math.round(n)));
}

export function newCardsPerDay(maxCards: number): number {
  return Math.min(MAX_NEW_PER_DAY, Math.max(MIN_NEW_PER_DAY, Math.round(maxCards * NEW_SHARE_OF_DAY)));
}

/** What an answer says about where it was given; one round is one session. */
interface TimedAnswer {
  cardId: string;
  sessionId: string;
  review: Date;
  durationMs?: number;
}

/**
 * Cards gone through: each counts once per round, however often it came back in it. Not once per day,
 * or right before an exam, where cards come again on the same day, a day would have no end.
 * The day is part of it because all answers from Anki share one session.
 */
export function cardsDone(logs: ReadonlyArray<Omit<TimedAnswer, 'durationMs'>>): number {
  return new Set(logs.map((l) => `${learningDayKey(l.review)}/${l.sessionId}/${l.cardId}`)).size;
}

/* ---------- Time: for the statistics and „etwa 40 Min.“ only ---------- */

/** The screen stays on during a round. An answer that took longer was a break in part and counts only up to here. */
export const CARD_TIME_CAP_MS = 90_000;
/** From here on it was nothing but a break, which says nothing about the pace. */
export const BREAK_MS = 5 * 60_000;

/** Learning time an answer contributes (visible time only, see Sprint; capped). `cpm` for old logs without one. */
export function cardTime(durationMs: number | undefined, cpm: number): number {
  if (durationMs === undefined || !(durationMs > 0)) return 60_000 / cpm;
  return Math.min(CARD_TIME_CAP_MS, durationMs);
}

/** Sum of learning time over answers (ms). */
export function activeTime(durationsMs: ReadonlyArray<number | undefined>, cpm: number): number {
  return durationsMs.reduce<number>((t, d) => t + cardTime(d, cpm), 0);
}

/**
 * Cards per minute from the own answers, with everything a card takes in a round: a missed one comes back.
 * The mean, not the median: that is what adds up to minutes.
 */
export function cardsPerMinute(recent: readonly TimedAnswer[]): number {
  const valid = recent.filter((l) => l.durationMs !== undefined && l.durationMs > 500 && l.durationMs < BREAK_MS);
  if (valid.length < MIN_SAMPLES_FOR_REAL_PACE) return DEFAULT_CARDS_PER_MINUTE;
  const ms = valid.reduce((t, l) => t + Math.min(CARD_TIME_CAP_MS, l.durationMs!), 0);
  return Math.min(12, Math.max(0.5, (cardsDone(valid) * 60_000) / ms));
}

/** Minutes as shown: whole minutes, at least 1. */
export function shownMinutes(ms: number): number {
  return Math.max(1, Math.round(ms / 60_000));
}

export function estimateMinutes(cardCount: number, cpm: number): number {
  return Math.max(1, Math.round(cardCount / cpm));
}
