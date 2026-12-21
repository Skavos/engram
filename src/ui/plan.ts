/**
 * Glue between Dexie and src/core: what is today's plan, what goes into a sprint.
 * No React in here.
 */
import { Rating, State } from '../core/scheduler';
import { addDays, calendarDaysBetween } from '../core/time';
import { examTarget, isFinalSprint } from '../core/priority';
import { forecastExamRecall, type Forecast } from '../core/forecast';
import { cardsPerMinute, dailyGoal, estimateMinutes, newCardsPerDay, sprintSize } from '../core/goal';
import { isReentry } from '../core/reentry';
import { buildDayQueue, buildExtraRound, type QueueMode } from '../core/queue';
import { dueByEndOfTomorrow, meanRetention, weekRhythm } from '../core/stats';
import type { SessionKind } from '../core/session';
import type { Card, Deck, ReviewLogEntry, Settings } from '../core/types';
import { db } from '../db/db';
import { activeDayKeys, getSettings, recentDurations, todayLogs } from '../db/repo';

export const BACKUP_HINT_DAYS = 14;

export interface DayContext {
  now: Date;
  settings: Settings;
  decks: Deck[];
  cards: Card[];
  logsToday: ReviewLogEntry[];
  cpm: number;
  goal: number;
  doneToday: number;
  newAllowed: number;
  reentry: boolean;
  /** Cards rated Good/Easy today – excluded from extra rounds. */
  goodToday: Set<string>;
}

export async function loadDayContext(now = new Date()): Promise<DayContext> {
  const [settings, decks, cards, logsToday, durations] = await Promise.all([
    getSettings(),
    db.decks.toArray(),
    db.cards.toArray(),
    todayLogs(now),
    recentDurations(),
  ]);
  const cpm = cardsPerMinute(durations);
  const goal = dailyGoal(settings.dailyMinutes, cpm);
  const newToday = logsToday.filter((l) => l.state === State.New).length;
  const goodToday = new Set(
    logsToday.filter((l) => l.rating === Rating.Good || l.rating === Rating.Easy).map((l) => l.cardId),
  );
  // Re-entry is decided by the pause *before* today's first review.
  const firstToday = logsToday.reduce<Date | undefined>(
    (min, l) => (!min || l.review < min ? l.review : min),
    undefined,
  );
  const lastBeforeToday = firstToday ? undefined : settings.lastActiveAt;
  return {
    now,
    settings,
    decks,
    cards,
    logsToday,
    cpm,
    goal,
    doneToday: logsToday.length,
    newAllowed: Math.max(0, newCardsPerDay(goal) - newToday),
    reentry: isReentry(lastBeforeToday, now),
    goodToday,
  };
}

export function deckExam(deck: Deck, now: Date): Date | null {
  return examTarget(deck.examDate, now);
}

export function inFinalSprint(deck: Deck, now: Date): boolean {
  const exam = deckExam(deck, now);
  return !!exam && isFinalSprint(now, exam);
}

export function cardsOf(ctx: DayContext, deckId: string): Card[] {
  return ctx.cards.filter((c) => c.deckId === deckId);
}

export function goalQueue(ctx: DayContext, deck: Deck): { cards: Card[]; mode: QueueMode } {
  return buildDayQueue({
    cards: cardsOf(ctx, deck.id),
    now: ctx.now,
    exam: deckExam(deck, ctx.now),
    reentry: ctx.reentry,
    // the goal is served in ≈ 5-minute blocks
    limit: Math.min(sprintSize(ctx.cpm), Math.max(0, ctx.goal - ctx.doneToday)),
    newAllowed: ctx.newAllowed,
    dailyTarget: ctx.goal,
  });
}

export function extraQueue(ctx: DayContext, deck: Deck): Card[] {
  return buildExtraRound({
    cards: cardsOf(ctx, deck.id),
    now: ctx.now,
    exam: deckExam(deck, ctx.now),
    doneToday: ctx.goodToday,
  });
}

export function sessionQueue(ctx: DayContext, deck: Deck, kind: SessionKind): { cards: Card[]; mode: QueueMode } {
  return kind === 'goal' ? goalQueue(ctx, deck) : { cards: extraQueue(ctx, deck), mode: 'normal' };
}

export interface PlanOption {
  deck: Deck;
  kind: SessionKind;
  count: number;
  minutes: number;
}

export interface DashboardPlan {
  hasCards: boolean;
  /** Minutes left of today's goal (all blocks). */
  goalMinutesLeft: number;
  goalReached: boolean;
  reentry: boolean;
  /** Decks that have something to do, best first. */
  options: PlanOption[];
  nextExam: { deck: Deck; days: number } | null;
  week: { days: boolean[]; count: number };
  backupHint: boolean;
  pendingDrafts: number;
}

function deckRank(deck: Deck, now: Date): number {
  const exam = deckExam(deck, now);
  return exam ? calendarDaysBetween(now, exam) : Number.POSITIVE_INFINITY;
}

export async function loadDashboard(now = new Date()): Promise<DashboardPlan> {
  const ctx = await loadDayContext(now);
  const [activeDays, pendingDrafts] = await Promise.all([activeDayKeys(addDays(now, -6)), db.drafts.count()]);

  const byPriority = (a: PlanOption, b: PlanOption) =>
    deckRank(a.deck, now) - deckRank(b.deck, now) || b.count - a.count;

  const goalOptions: PlanOption[] = ctx.decks
    .map((deck) => {
      const count = goalQueue(ctx, deck).cards.length;
      return { deck, kind: 'goal' as const, count, minutes: estimateMinutes(count, ctx.cpm) };
    })
    .filter((o) => o.count > 0)
    .sort(byPriority);

  const goalReached = ctx.doneToday >= ctx.goal || goalOptions.length === 0;
  const options = goalReached
    ? ctx.decks
        .map((deck) => {
          const count = extraQueue(ctx, deck).length;
          return { deck, kind: 'extra' as const, count, minutes: estimateMinutes(count, ctx.cpm) };
        })
        .filter((o) => o.count > 0)
        .sort(byPriority)
    : goalOptions;

  const exams = ctx.decks
    .map((deck) => ({ deck, exam: deckExam(deck, now) }))
    .filter((x): x is { deck: Deck; exam: Date } => x.exam !== null)
    .sort((a, b) => a.exam.getTime() - b.exam.getTime());
  const first = exams[0];

  const oldestCard = ctx.cards.reduce<Date | undefined>(
    (min, c) => (!min || c.createdAt < min ? c.createdAt : min),
    undefined,
  );
  const backupRef = ctx.settings.lastBackupAt ?? oldestCard;
  const backupHint = !!backupRef && calendarDaysBetween(backupRef, now) > BACKUP_HINT_DAYS;

  return {
    hasCards: ctx.cards.length > 0,
    goalMinutesLeft: estimateMinutes(Math.max(0, ctx.goal - ctx.doneToday), ctx.cpm),
    goalReached,
    reentry: ctx.reentry && !goalReached,
    options,
    nextExam: first ? { deck: first.deck, days: Math.max(0, calendarDaysBetween(now, first.exam)) } : null,
    week: weekRhythm(activeDays, now),
    backupHint,
    pendingDrafts,
  };
}

/* ---------- Abschluss ---------- */

export interface RetentionMetric {
  label: string;
  value: number | null;
}

/** The deck-level number shown before/after a session: exam recall if there is an exam, else recall tomorrow. */
export function deckMetric(deck: Deck, cards: Card[], now: Date): RetentionMetric {
  const exam = deckExam(deck, now);
  if (exam) return { label: 'Klausur-Abruf', value: meanRetention(cards, exam, true) };
  return { label: 'Abruf morgen', value: meanRetention(cards, addDays(now, 1), false) };
}

export async function tomorrowPreview(now = new Date()): Promise<{ cards: number; minutes: number }> {
  const ctx = await loadDayContext(now);
  const due = Math.min(ctx.goal, dueByEndOfTomorrow(ctx.cards, now));
  return { cards: due, minutes: estimateMinutes(due, ctx.cpm) };
}

export async function weekNow(now = new Date()) {
  return weekRhythm(await activeDayKeys(addDays(now, -6)), now);
}

/** After a block: is there more of today's goal? Prefers the same deck. */
export async function nextGoalBlock(preferDeckId: string, now = new Date()): Promise<PlanOption | null> {
  const ctx = await loadDayContext(now);
  if (ctx.doneToday >= ctx.goal) return null;
  const decks = [...ctx.decks].sort((a, b) => (a.id === preferDeckId ? -1 : b.id === preferDeckId ? 1 : 0));
  for (const deck of decks) {
    const count = goalQueue(ctx, deck).cards.length;
    if (count > 0) return { deck, kind: 'goal', count, minutes: estimateMinutes(count, ctx.cpm) };
  }
  return null;
}

export interface ExamForecast extends Forecast {
  deck: Deck;
  days: number;
}

export interface ForecastBase {
  ctx: DayContext;
}

/**
 * Phase 2: predicted exam recall per deck with an exam date, for a given number of
 * minutes per day. The daily goal is split across decks by their share of active cards.
 */
export function examForecasts(base: ForecastBase, dailyMinutes: number): ExamForecast[] {
  const { ctx } = base;
  const goal = dailyGoal(dailyMinutes, ctx.cpm);
  const activeTotal = ctx.cards.filter((c) => !c.suspended).length || 1;
  const out: ExamForecast[] = [];
  for (const deck of ctx.decks) {
    const exam = deckExam(deck, ctx.now);
    if (!exam) continue;
    const cards = cardsOf(ctx, deck.id);
    const share = cards.filter((c) => !c.suspended).length / activeTotal;
    if (share === 0) continue;
    const perDay = Math.max(1, Math.round(goal * share));
    const todayRemaining = Math.max(0, Math.round((goal - ctx.doneToday) * share));
    out.push({
      deck,
      days: Math.max(0, calendarDaysBetween(ctx.now, exam)),
      ...forecastExamRecall({ cards, now: ctx.now, exam, perDay, todayRemaining }),
    });
  }
  return out.sort((a, b) => a.days - b.days);
}
