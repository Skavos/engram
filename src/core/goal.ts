/** §3.4: daily goal instead of a daily limit. */
export const DEFAULT_CARDS_PER_MINUTE = 8;
export const MIN_SAMPLES_FOR_REAL_PACE = 30;
export const DAILY_MINUTES_MIN = 10;
export const DAILY_MINUTES_MAX = 60;
/** Longer days would add next to nothing, the due cards of a few hundred fit (docs/UX-PRUEFUNG.md). */
export const DEFAULT_MAX_MINUTES = 45;
/** Share of the daily goal that may be new cards (decks without exam date). */
export const NEW_SHARE_OF_GOAL = 0.2;
export const MIN_NEW_PER_DAY = 5;
/** As in Anki: whoever takes on more has twice the reviews weeks later. */
export const MAX_NEW_PER_DAY = 20;

export function clampDailyMinutes(m: number): number {
  return Math.min(DAILY_MINUTES_MAX, Math.max(DAILY_MINUTES_MIN, Math.round(m)));
}

/**
 * One card counts at most this long towards learning time – the screen stays on during a sprint,
 * so a phone left lying around must not fill the daily goal.
 */
export const CARD_TIME_CAP_MS = 90_000;

/** Learning time a card contributes (visible time only, see Sprint; capped). */
export function cardTime(durationMs: number | undefined, cpm: number): number {
  if (durationMs === undefined || !(durationMs > 0)) return 60_000 / cpm;
  return Math.min(CARD_TIME_CAP_MS, durationMs);
}

/** Sum of learning time over answers (ms). */
export function activeTime(durationsMs: ReadonlyArray<number | undefined>, cpm: number): number {
  return durationsMs.reduce<number>((t, d) => t + cardTime(d, cpm), 0);
}

/**
 * Cards per minute: start estimate 8, later from real answer times. The mean (of capped times)
 * is what adds up to minutes; answers over 5 min were breaks and are left out.
 */
export function cardsPerMinute(recentDurationsMs: readonly number[]): number {
  const valid = recentDurationsMs.filter((d) => d > 500 && d < 5 * 60_000);
  if (valid.length < MIN_SAMPLES_FOR_REAL_PACE) return DEFAULT_CARDS_PER_MINUTE;
  const mean = valid.reduce((t, d) => t + Math.min(CARD_TIME_CAP_MS, d), 0) / valid.length;
  return Math.min(12, Math.max(1, 60_000 / mean));
}

export function dailyGoal(dailyMinutes: number, cpm: number): number {
  return Math.max(1, Math.round(clampDailyMinutes(dailyMinutes) * cpm));
}

export function newCardsPerDay(goal: number): number {
  return Math.min(MAX_NEW_PER_DAY, Math.max(MIN_NEW_PER_DAY, Math.round(goal * NEW_SHARE_OF_GOAL)));
}

/** A sprint is a block of about 5 minutes; the daily goal is served block by block. */
export const SPRINT_MINUTES = 5;

export function sprintSize(cpm: number, budgetMs = SPRINT_MINUTES * 60_000): number {
  return Math.max(1, Math.round((budgetMs / 60_000) * cpm));
}

/** Less than this left of the daily goal counts as reached (no „noch 0 Min.“). */
export const GOAL_SLACK_MS = 30_000;

/** Today's goal is time: reached once the learning time today reaches the daily minutes. */
export function goalTimeLeft(dailyMinutes: number, activeMsToday: number): number {
  const left = clampDailyMinutes(dailyMinutes) * 60_000 - activeMsToday;
  return left < GOAL_SLACK_MS ? 0 : left;
}

/** The next block: ≈ 5 minutes, or what is left of the goal (at least one minute). */
export function blockBudget(timeLeftMs: number): number {
  return Math.max(60_000, Math.min(SPRINT_MINUTES * 60_000, timeLeftMs));
}

/** Minutes as shown: whole minutes, at least 1. */
export function shownMinutes(ms: number): number {
  return Math.max(1, Math.round(ms / 60_000));
}

/** The minutes of a plan spread over its parts by their number of cards, whole and adding up to the plan; 0 = less than half a minute. */
export function shareMinutes(minutes: number, counts: readonly number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((n) => (minutes * n) / total);
  const out = exact.map(Math.floor);
  const byRest = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let k = 0, left = minutes - out.reduce((a, b) => a + b, 0); k < left; k++) out[byRest[k]!.i]!++;
  return out;
}

/** Cards to have at hand for a time budget – generous, the block ends by time, not by count. */
export function cardsForBudget(budgetMs: number, cpm: number): number {
  return Math.max(10, Math.ceil((budgetMs / 60_000) * cpm * 1.5));
}

export function estimateMinutes(cardCount: number, cpm: number): number {
  return Math.max(1, Math.round(cardCount / cpm));
}
