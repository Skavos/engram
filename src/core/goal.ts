/** §3.4: daily goal instead of a daily limit. */
export const DEFAULT_CARDS_PER_MINUTE = 8;
export const MIN_SAMPLES_FOR_REAL_PACE = 30;
export const DAILY_MINUTES_MIN = 10;
export const DAILY_MINUTES_MAX = 60;
export const DEFAULT_DAILY_MINUTES = 15;
/** Share of the daily goal that may be new cards (decks without exam date). */
export const NEW_SHARE_OF_GOAL = 0.2;
export const MIN_NEW_PER_DAY = 5;

export function clampDailyMinutes(m: number): number {
  return Math.min(DAILY_MINUTES_MAX, Math.max(DAILY_MINUTES_MIN, Math.round(m)));
}

/** Cards per minute: start estimate 8, later from real answer times (median, robust to breaks). */
export function cardsPerMinute(recentDurationsMs: readonly number[]): number {
  const valid = recentDurationsMs.filter((d) => d > 500 && d < 5 * 60_000);
  if (valid.length < MIN_SAMPLES_FOR_REAL_PACE) return DEFAULT_CARDS_PER_MINUTE;
  const sorted = valid.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.min(12, Math.max(2, 60_000 / median));
}

export function dailyGoal(dailyMinutes: number, cpm: number): number {
  return Math.max(1, Math.round(clampDailyMinutes(dailyMinutes) * cpm));
}

export function newCardsPerDay(goal: number): number {
  return Math.max(MIN_NEW_PER_DAY, Math.round(goal * NEW_SHARE_OF_GOAL));
}

/** A sprint is a block of about 5 minutes; the daily goal is served block by block. */
export const SPRINT_MINUTES = 5;

export function sprintSize(cpm: number): number {
  return Math.max(10, Math.round(SPRINT_MINUTES * cpm));
}

export function estimateMinutes(cardCount: number, cpm: number): number {
  return Math.max(1, Math.round(cardCount / cpm));
}
