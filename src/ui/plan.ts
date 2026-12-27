/**
 * Glue between Dexie and src/core: what is today's plan, what goes into a sprint.
 * No React in here.
 */
import { CURVE_DAYS, forgettingCurves, type Curve } from '../core/curves';
import { Rating, State } from '../core/scheduler';
import { addDays, calendarDaysBetween, learningDayKey, learningDayStart } from '../core/time';
import { examGain, examTarget, isFinalSprint } from '../core/priority';
import type { Advice } from '../core/advice';
import type { Forecast, ForecastInput } from '../core/forecast';
import { USUAL_DAYS, usualMinutes } from '../core/metrics';
import {
  activeTime,
  blockBudget,
  cardsForBudget,
  cardsPerMinute,
  clampDailyMinutes,
  DAILY_MINUTES_MAX,
  DAILY_MINUTES_MIN,
  dailyGoal,
  estimateMinutes,
  goalTimeLeft,
  newCardsPerDay,
  shareMinutes,
  shownMinutes,
  sprintSize,
} from '../core/goal';
import { isDue, isNew, memoryBefore } from '../core/scheduler';
import { isReentry } from '../core/reentry';
import { buildDayQueue, buildExtraRound, EXTRA_ROUND_SIZE, buildFullRound, type QueueMode } from '../core/queue';
import { layoutSession } from '../core/session';
import {
  learningWeekStart,
  meanRetention,
  securedCount,
  WEEK_TARGET_DAYS,
  weekDecks,
  weekRhythm,
  type WeekRhythm,
} from '../core/stats';
import type { SessionKind } from '../core/session';
import type { Card, Deck, ReviewLogEntry, Settings } from '../core/types';
import { contentChanged } from '../core/leech';
import { toneOf, type Tone } from '../core/tones';
import { topicKey } from '../core/topics';
import { db, type DraftCard } from '../db/db';
import { getSettings, logsSince, recentDurations, todayLogs } from '../db/repo';
import { CHECKED_ROUND, openChecked, restingIds, type CheckedCard } from '../core/checking';
import { comingMinutes, settleMinutes } from './amount';
import { checkedToday } from './checked';
import type { ForecastJob } from './forecast.worker';
import { roundStart } from './round';

export const BACKUP_HINT_DAYS = 7;

export interface DayContext {
  now: Date;
  settings: Settings;
  decks: Deck[];
  cards: Card[];
  logsToday: ReviewLogEntry[];
  cpm: number;
  /** Cards per day the daily minutes amount to (for new-card quota and exam planning). */
  goal: number;
  doneToday: number;
  /** Learning time today (visible answer time, capped per card). */
  activeMsToday: number;
  /** What is left of today's goal in ms; 0 = goal reached. */
  timeLeftMs: number;
  newAllowed: number;
  reentry: boolean;
  /** Cards whose last answer today was Good/Easy – they are done for today, except right before an exam. */
  goodToday: Set<string>;
  /** Accepted in „Prüfen“ today. */
  checked: CheckedCard[];
  /** Not in today's usual rounds because of „Prüfen“ (core/checking). */
  resting: Set<string>;
}
/** A new importance alone is no reason to hold a card back. */
function changes(d: DraftCard, cards: readonly Card[]): boolean {
  const card = cards.find((c) => c.id === d.revises);
  return !!card && !card.suspended && contentChanged(card, d);
}

export async function loadDayContext(now = new Date()): Promise<DayContext> {
  const [settings, decks, cards, logsToday, durations, waiting] = await Promise.all([
    getSettings(),
    db.decks.toArray(),
    db.cards.toArray(),
    todayLogs(now),
    recentDurations(200, now),
    // Only for the day the suggestions came: a forgotten pile must not take cards out of learning.
    db.drafts.where('importedAt').aboveOrEqual(learningDayStart(now)).toArray(),
  ]);
  const checked = checkedToday(now);
  const cpm = cardsPerMinute(durations);
  const goal = dailyGoal(settings.dailyMinutes, cpm);
  const newToday = logsToday.filter((l) => l.state === State.New).length;
  const lastToday = new Map(
    logsToday
      .filter((l) => l.rating !== Rating.Manual)
      .sort((a, b) => a.review.getTime() - b.review.getTime())
      .map((l) => [l.cardId, l.rating] as const),
  );
  const goodToday = new Set([...lastToday].filter(([, r]) => r === Rating.Good || r === Rating.Easy).map(([id]) => id));
  // Re-entry is decided by the pause *before* today's first review.
  const firstToday = logsToday.reduce<Date | undefined>(
    (min, l) => (!min || l.review < min ? l.review : min),
    undefined,
  );
  const lastBeforeToday = firstToday ? undefined : settings.lastActiveAt;
  const activeMsToday = activeTime(
    logsToday.map((l) => l.durationMs),
    cpm,
  );
  return {
    activeMsToday,
    timeLeftMs: goalTimeLeft(settings.dailyMinutes, activeMsToday),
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
    checked,
    resting: restingIds(waiting.flatMap((d) => (d.revises && changes(d, cards) ? d.revises : [])), checked),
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

/** Cards the usual rounds may take today. Right before the exam nothing rests. */
function availableCards(ctx: DayContext, deck: Deck): Card[] {
  const cards = cardsOf(ctx, deck.id);
  return ctx.resting.size === 0 || inFinalSprint(deck, ctx.now) ? cards : cards.filter((c) => !ctx.resting.has(c.id));
}

/**
 * Cards checked today that go first in the deck's next round. Not after a pause (§3.5 starts easy) and
 * not right before the exam, where the shakiest cards go first anyway – new ones among them.
 */
function checkedFirst(ctx: DayContext, deck: Deck, max: number): Card[] {
  if (ctx.reentry || inFinalSprint(deck, ctx.now)) return [];
  return openChecked(cardsOf(ctx, deck.id), ctx.checked).slice(0, max);
}

const without = (cards: Card[], taken: Card[]) => (taken.length ? cards.filter((c) => !taken.includes(c)) : cards);

/** `whole`: nothing was cut off, these are all cards the deck has for today. */
export function goalQueue(ctx: DayContext, deck: Deck, max?: number): { cards: Card[]; mode: QueueMode; whole: boolean } {
  // The goal is served in blocks of real minutes; the block ends by time (Sprint),
  // so keep more cards at hand than the minutes are likely to need.
  const limit = ctx.timeLeftMs === 0 ? 0 : (max ?? cardsForBudget(goalBudget(ctx), ctx.cpm));
  // At most half: what is due must not wait because of a big import.
  const first = checkedFirst(ctx, deck, Math.floor(limit / 2));
  const open = availableCards(ctx, deck);
  const { cards, mode } = buildDayQueue({
    // A card known today waits for another day: ten minutes later it adds next to nothing, and a day
    // that was „geschafft“ would start over with the same cards.
    cards: without(inFinalSprint(deck, ctx.now) ? open : open.filter((c) => !ctx.goodToday.has(c.id)), first),
    now: ctx.now,
    exam: deckExam(deck, ctx.now),
    reentry: ctx.reentry,
    limit: limit - first.length,
    newAllowed: Math.max(0, ctx.newAllowed - first.filter((c) => isNew(c.fsrs)).length),
    dailyTarget: ctx.goal,
  });
  return { cards: first.length ? layoutSession([...first, ...cards], ctx.now, { warmup: true }) : cards, mode, whole: first.length + cards.length < limit };
}

/** Today's recommendation: what is done, what is left of it, and what came on top. */
export interface DayGoal {
  reached: boolean;
  /** Learned today, everything counted. */
  doneMinutes: number;
  /** Still recommended: the time that is left, or less if fewer cards are waiting. */
  leftMinutes: number;
  /** About as many cards as fit into that time … */
  cards: number;
  /** … and how many of them are new. */
  fresh: number;
  /** Learned after today's minutes were full. */
  extraMinutes: number;
  /** `leftMinutes` by deck id: which decks today's plan is made of. */
  byDeck: Record<string, number>;
}

/** The first answer to each card of the day. */
function firstAnswers(logs: readonly ReviewLogEntry[]): Map<string, ReviewLogEntry> {
  const first = new Map<string, ReviewLogEntry>();
  for (const l of [...logs].sort((a, b) => a.review.getTime() - b.review.getTime())) if (l.rating !== Rating.Manual && !first.has(l.cardId)) first.set(l.cardId, l);
  return first;
}

/**
 * Minutes each deck still has of its share of the day, as it stood before the first answer (null then).
 * Shared out anew after every round, the decks would take turns in ever smaller pieces.
 */
function sharesLeft(ctx: DayContext): Record<string, number> | null {
  if (ctx.logsToday.length === 0 || ctx.decks.length < 2) return null;
  const first = firstAnswers(ctx.logsToday);
  const { byDeck } = dayGoal({
    ...ctx,
    cards: ctx.cards.map((c) => (first.has(c.id) ? { ...c, fsrs: { ...memoryBefore(c.fsrs, first.get(c.id)!), due: ctx.now } } : c)),
    logsToday: [],
    activeMsToday: 0,
    timeLeftMs: goalTimeLeft(ctx.settings.dailyMinutes, 0),
    newAllowed: newCardsPerDay(ctx.goal),
    reentry: false,
    goodToday: new Set(),
  });
  const done = (id: string) => activeTime(ctx.logsToday.filter((l) => l.deckId === id).map((l) => l.durationMs), ctx.cpm) / 60_000;
  return Object.fromEntries(Object.entries(byDeck).map(([id, minutes]) => [id, Math.max(0, minutes - done(id))]));
}

/** About as many cards as fit into what is left of today's time. */
const cardsInTime = (ctx: DayContext) => (ctx.timeLeftMs === 0 ? 0 : Math.max(1, Math.round((ctx.timeLeftMs / 60_000) * ctx.cpm)));

/** Five minutes after five minutes, for the deck where they bring most, until the time is used up. */
function dayGoal(ctx: DayContext): DayGoal {
  const full = cardsInTime(ctx);
  const size = sprintSize(ctx.cpm, goalBudget(ctx));
  let { newAllowed } = ctx;
  let cards = 0;
  let fresh = 0;
  let shares = full ? sharesLeft(ctx) : null;
  const open = full ? ctx.decks.map((deck) => ({ deck, cards: goalQueue(ctx, deck, full).cards, taken: 0 })) : [];
  while (cards < full) {
    const room = (o: (typeof open)[number]) => Math.min(size, full - cards, shares ? Math.round((shares[o.deck.id] ?? 0) * ctx.cpm) - o.taken : full);
    const next = open
      .map((o) => ({ ...o, from: o, cards: o.cards.slice(0, Math.max(0, room(o))) }))
      .filter((o) => o.cards.length > 0)
      .sort(byBenefit(ctx))[0];
    if (!next) {
      if (!shares) break;
      // A deck held less than its share: the time goes to the others.
      shares = null;
      continue;
    }
    next.from.cards = next.from.cards.slice(next.cards.length);
    const exam = deckExam(next.deck, ctx.now);
    for (const c of next.cards) {
      if (cards >= full) break;
      if (isNew(c.fsrs)) {
        // The allowance is shared by all decks; an exam goes before it (core/queue).
        if (!exam && newAllowed === 0) continue;
        newAllowed = Math.max(0, newAllowed - 1);
        fresh++;
      }
      cards++;
      next.from.taken++;
    }
  }
  const leftMinutes = cards === 0 ? 0 : cards >= full ? shownMinutes(ctx.timeLeftMs) : estimateMinutes(cards, ctx.cpm);
  const minutes = shareMinutes(leftMinutes, open.map((o) => o.taken));
  const extraMs = ctx.activeMsToday - clampDailyMinutes(ctx.settings.dailyMinutes) * 60_000;
  return {
    reached: cards === 0,
    doneMinutes: ctx.logsToday.length ? shownMinutes(ctx.activeMsToday) : 0,
    leftMinutes,
    cards,
    fresh,
    // A round that ran over by a missed card or two is no extra learning.
    extraMinutes: extraMs >= 3 * 60_000 ? shownMinutes(extraMs) : 0,
    byDeck: Object.fromEntries(open.map((o, i) => [o.deck.id, minutes[i]!])),
  };
}

export async function todaysGoal(now = new Date()): Promise<DayGoal> {
  return dayGoal(await loadDayContext(now));
}

/** What an extra round is made of, so it is clear why these cards. */
export interface ExtraMix {
  due: number;
  fresh: number;
  /** Not due yet. */
  early: number;
}

function extraMix(cards: Card[], now: Date): ExtraMix {
  const fresh = cards.filter((c) => isNew(c.fsrs)).length;
  const due = cards.filter((c) => !isNew(c.fsrs) && isDue(c.fsrs, now)).length;
  return { due, fresh, early: cards.length - due - fresh };
}

/** Time budget of the next goal block (≈ 5 min or what is left of today's goal). */
export function goalBudget(ctx: DayContext): number {
  return blockBudget(ctx.timeLeftMs);
}

/** Minutes shown for a goal block: the budget – or less, if fewer cards are waiting. */
function goalBlockMinutes(ctx: DayContext, count: number): number {
  return shownMinutes(Math.min(goalBudget(ctx), (count * 60_000) / ctx.cpm));
}

export function extraQueue(ctx: DayContext, deck: Deck): Card[] {
  // Ten new cards in a row would be a hard start: two places stay for cards that are already known.
  const first = checkedFirst(ctx, deck, EXTRA_ROUND_SIZE - 2);
  const rest = buildExtraRound({
    cards: without(availableCards(ctx, deck), first),
    now: ctx.now,
    exam: deckExam(deck, ctx.now),
    doneToday: ctx.goodToday,
    size: EXTRA_ROUND_SIZE - first.length,
  });
  return first.length ? layoutSession([...first, ...rest], ctx.now, { warmup: true }) : rest;
}

export function sessionQueue(
  ctx: DayContext,
  deck: Deck,
  kind: SessionKind,
  topic?: string,
): { cards: Card[]; mode: QueueMode; whole?: boolean } {
  if (kind === 'goal') return goalQueue(ctx, deck);
  if (kind === 'all') return { cards: fullRound(ctx, deck, topic).cards, mode: 'normal' };
  if (kind === 'fresh') return { cards: checkedQueue(ctx, deck), mode: 'normal' };
  return { cards: extraQueue(ctx, deck), mode: 'normal' };
}

/** The next round of cards accepted today: same topic back to back (§3.6), no warm-up needed. */
function checkedQueue(ctx: DayContext, deck: Deck): Card[] {
  return layoutSession(openChecked(cardsOf(ctx, deck.id), ctx.checked).slice(0, CHECKED_ROUND), ctx.now, { warmup: false });
}

export interface CheckedRound {
  deck: Deck;
  /** Cards in the next round … */
  count: number;
  /** … out of all still open in this deck. */
  total: number;
  minutes: number;
}

/** One deck at a time, the one with the most checked cards first. */
function checkedRoundOf(ctx: DayContext): CheckedRound | null {
  const best = ctx.decks
    .map((deck) => ({ deck, open: openChecked(cardsOf(ctx, deck.id), ctx.checked) }))
    .sort((a, b) => b.open.length - a.open.length)[0];
  if (!best || best.open.length === 0) return null;
  const count = Math.min(CHECKED_ROUND, best.open.length);
  return { deck: best.deck, count, total: best.open.length, minutes: estimateMinutes(count, ctx.cpm) };
}

export async function nextCheckedRound(now = new Date()): Promise<CheckedRound | null> {
  return checkedRoundOf(await loadDayContext(now));
}

export interface FullRound {
  /** Still open in this round. */
  cards: Card[];
  /** A round is under way today. */
  started: boolean;
  /** Cards of the round already behind. */
  done: number;
}

const inTopic = (cards: Card[], topic?: string) => (topic ? cards.filter((c) => topicKey(c.topic) === topic) : cards);

/** „Alle durchgehen“: the rest of today's round through the deck (or one topic), or all of it if there is none. */
export function fullRound(ctx: DayContext, deck: Deck, topic?: string): FullRound {
  const since = roundStart(deck.id, ctx.now, topic);
  const missed = new Set<string>();
  if (since) {
    const logs = ctx.logsToday.filter((l) => l.deckId === deck.id && l.review >= since);
    for (const l of logs.sort((a, b) => a.review.getTime() - b.review.getTime())) {
      if (l.rating === Rating.Again) missed.add(l.cardId);
      else if (l.rating !== Rating.Manual) missed.delete(l.cardId);
    }
  }
  const all = inTopic(availableCards(ctx, deck), topic).filter((c) => !c.suspended);
  const cards = buildFullRound({ cards: all, now: ctx.now, since, missed });
  return { cards, started: !!since, done: all.length - cards.length };
}

export interface RoundInfo {
  count: number;
  minutes: number;
  started: boolean;
}

/** Null once today's round is complete or if there is nothing to go through. */
function roundInfo(ctx: DayContext, deck: Deck, topic?: string): RoundInfo | null {
  const { cards, started } = fullRound(ctx, deck, topic);
  return cards.length ? { count: cards.length, minutes: estimateMinutes(cards.length, ctx.cpm), started } : null;
}

/** For the deck screen: a finished round can be started again. `resting`: cards that sit out today; `next`: the round the start page offers for this deck. */
export async function deckRound(deckId: string, now = new Date(), topic?: string): Promise<{ round: RoundInfo | null; resting: number; next: PlanOption | null } | null> {
  const ctx = await loadDayContext(now);
  const deck = ctx.decks.find((d) => d.id === deckId);
  if (!deck) return null;
  const open = roundInfo(ctx, deck, topic);
  const active = (cards: Card[]) => cards.filter((c) => !c.suspended).length;
  const all = active(inTopic(availableCards(ctx, deck), topic));
  return {
    next: goalOption(ctx, deck, dayGoal(ctx).byDeck) ?? extraOption(ctx, deck),
    round: open ?? (all ? { count: all, minutes: estimateMinutes(all, ctx.cpm), started: false } : null),
    resting: active(inTopic(cardsOf(ctx, deckId), topic)) - all,
  };
}

/** What is left of a round that was interrupted (end screen). */
export async function roundLeft(deckId: string, now = new Date(), topic?: string): Promise<RoundInfo | null> {
  const ctx = await loadDayContext(now);
  const deck = ctx.decks.find((d) => d.id === deckId);
  return deck ? roundInfo(ctx, deck, topic) : null;
}

export interface PlanOption {
  deck: Deck;
  kind: SessionKind;
  count: number;
  minutes: number;
  /** Extra rounds only. */
  mix?: ExtraMix;
  /** Shortly before the exam: going through everything is offered as well. */
  round?: RoundInfo;
  /** The cards of the round. */
  cards: Card[];
}

function goalOption(ctx: DayContext, deck: Deck, byDeck: DayGoal['byDeck']): PlanOption | null {
  const { cards } = goalQueue(ctx, deck);
  return cards.length ? { deck, kind: 'goal', cards, count: cards.length, minutes: roundMinutes(ctx, deck, cards.length, byDeck) } : null;
}

/**
 * How long a round of the daily goal lasts: all that today's plan holds for the deck, in one go. Only the
 * first one after a pause, and a deck that is not planned today, take a block of five minutes.
 */
function roundMinutes(ctx: DayContext, deck: Deck, cards: number, byDeck: DayGoal['byDeck']): number {
  return (!ctx.reentry && byDeck[deck.id]) || goalBlockMinutes(ctx, cards);
}

/** The time of a goal round in ms; 0 if the plan holds nothing for this deck. */
export function roundTime(ctx: DayContext, deck: Deck): number {
  const { cards } = goalQueue(ctx, deck);
  if (cards.length === 0) return 0;
  const { byDeck, leftMinutes } = dayGoal(ctx);
  // Alone it takes exactly the time that is left, not the rounded minutes.
  return !ctx.reentry && byDeck[deck.id] === leftMinutes ? Math.max(ctx.timeLeftMs, 60_000) : roundMinutes(ctx, deck, cards.length, byDeck) * 60_000;
}

/**
 * Time is up for this deck, estimated with one answer per card: more if everything planned for today
 * still fits, so that a deck is finished in one go, or if no other deck comes first.
 */
export function moreRoundTime(ctx: DayContext, deck: Deck): number {
  return dayGoal(ctx).cards < cardsInTime(ctx) || nextOf(ctx)?.deck.id === deck.id ? roundTime(ctx, deck) : 0;
}

function extraOption(ctx: DayContext, deck: Deck): PlanOption | null {
  const cards = extraQueue(ctx, deck);
  return cards.length
    ? { deck, kind: 'extra', cards, count: cards.length, minutes: estimateMinutes(cards.length, ctx.cpm), mix: extraMix(cards, ctx.now) }
    : null;
}

/** The day a deck is learned for: its exam, or a month ahead – the end of its curves. */
export function deckHorizon(deck: Deck, now: Date): Date {
  return deckExam(deck, now) ?? addDays(now, CURVE_DAYS);
}

/**
 * Which deck comes next: the one whose next round adds the most recall on its day (§3.3, across decks).
 * By exam date alone one deck took all the time while the other waited: with the same date up to
 * 15 points less for the second one. Right before an exam that exam goes first; one that is over goes last.
 */
function byBenefit(ctx: DayContext): (a: { deck: Deck; cards: Card[] }, b: { deck: Deck; cards: Card[] }) => number {
  const { now } = ctx;
  // Goal queues carry spare cards in case of quick answers. Compare only what fits in the round.
  const size = ctx.timeLeftMs ? sprintSize(ctx.cpm, goalBudget(ctx)) : EXTRA_ROUND_SIZE;
  const gains = new Map<Card[], number>();
  const gain = ({ deck, cards }: { deck: Deck; cards: Card[] }) => {
    let g = gains.get(cards);
    if (g === undefined) gains.set(cards, (g = cards.slice(0, size).reduce((sum, c) => sum + examGain(c, now, deckHorizon(deck, now)), 0)));
    return g;
  };
  const turn = (deck: Deck) => (inFinalSprint(deck, now) ? calendarDaysBetween(now, deckExam(deck, now)!) : deck.examDate && !deckExam(deck, now) ? 100 : 50);
  return (a, b) => turn(a.deck) - turn(b.deck) || gain(b) - gain(a);
}

/** First the decks today's plan is made of. */
function byPlan(ctx: DayContext, byDeck: DayGoal['byDeck']): ReturnType<typeof byBenefit> {
  const planned = (deck: Deck) => Number((byDeck[deck.id] ?? 0) > 0);
  const benefit = byBenefit(ctx);
  return (a, b) => planned(b.deck) - planned(a.deck) || benefit(a, b);
}

/** What the front card of the box shows about its deck. */
export interface DeckOutlook {
  curves: Curve[];
  /** „Klausur in 24 Tagen“ or „In 30 Tagen“. */
  end: string;
  hasExam: boolean;
  secured: number;
}

export function deckOutlook(deck: Deck, cards: Card[], now: Date): DeckOutlook {
  const exam = deckExam(deck, now);
  const days = exam ? Math.max(0, calendarDaysBetween(now, exam)) : CURVE_DAYS;
  return {
    curves: forgettingCurves(cards, now, exam && exam > now ? exam : undefined),
    end: !exam ? `In ${CURVE_DAYS} Tagen` : days === 0 ? 'Klausur heute' : days === 1 ? 'Klausur morgen' : `Klausur in ${days} Tagen`,
    hasExam: !!exam,
    secured: securedCount(cards, now),
  };
}

export interface DecksToday {
  learned: number;
  of: number;
  /** The name of the last one left, if it is only one. */
  open?: string;
}

export interface Week extends WeekRhythm {
  /** Colours of the decks learned on each day, always in the same order. */
  tones: Tone[][];
  /** Decks learned today, out of all that had something to learn today. */
  today: DecksToday;
  /** The decks learned today, for the box that is closed at the end (CloseBox). */
  learnedToday: Array<{ id: string; name: string; tone: Tone }>;
}

/** Something due or new, no matter whether today's minutes are already used up: „1 von 2“ must not change its 2. */
function hasWork(ctx: DayContext, deck: Deck): boolean {
  const open = { ...ctx, timeLeftMs: 1, newAllowed: Math.max(1, ctx.newAllowed) };
  return goalQueue(open, deck, 1).cards.length > 0;
}

async function weekOf(ctx: DayContext): Promise<Week> {
  const { now, decks } = ctx;
  const logs = await logsSince(learningWeekStart(now), now);
  const ids = new Set(ctx.logsToday.map((l) => l.deckId));
  const learned = decks.filter((d) => ids.has(d.id));
  const open = decks.filter((d) => !ids.has(d.id) && hasWork(ctx, d));
  return {
    ...weekRhythm(new Set(logs.map((l) => learningDayKey(l.review))), now),
    tones: weekDecks(logs, now).map((ids) => decks.filter((d) => ids.has(d.id)).map(toneOf)),
    learnedToday: learned.map((d) => ({ id: d.id, name: d.name, tone: toneOf(d) })),
    today: { learned: learned.length, of: learned.length + open.length, open: open.length === 1 ? open[0]!.name : undefined },
  };
}

export interface DashboardPlan {
  hasCards: boolean;
  goal: DayGoal;
  goalReached: boolean;
  reentry: boolean;
  /** Decks that have something to do, best first. */
  options: PlanOption[];
  /** Per deck id, for the decks in `options`. */
  outlook: Record<string, DeckOutlook>;
  week: Week;
  backupHint: 'never' | 'old' | null;
  pendingDrafts: number;
  /** The decks they belong to. */
  pileDecks: string[];
  /** An exam is so close that learning goes before checking. */
  finalSprint: boolean;
  /** Decks whose next round brings cards checked today. */
  withChecked: Set<string>;
  /** Wenn-dann-Plan (core/habit). */
  studyCue?: string;
  studyCueElse?: string;
  decks: Deck[];
}

export async function loadDashboard(now = new Date()): Promise<DashboardPlan> {
  await settleMinutes(now);
  const ctx = await loadDayContext(now);
  const [week, drafts] = await Promise.all([weekOf(ctx), db.drafts.toArray()]);
  const pileDecks = [...new Set(drafts.map((d) => d.deckId))].flatMap((id) => ctx.decks.find((d) => d.id === id)?.name ?? []);

  const goal = dayGoal(ctx);
  const goalOptions = ctx.decks.flatMap((deck) => goalOption(ctx, deck, goal.byDeck) ?? []);
  const goalReached = ctx.timeLeftMs === 0 || goalOptions.length === 0;
  const useful = goalReached ? ctx.decks.flatMap((deck) => extraOption(ctx, deck) ?? []) : goalOptions;
  // Right before the exam the deck stays here even if every card should be safe: the learner decides.
  const options = [
    ...useful,
    ...ctx.decks
      .filter((deck) => inFinalSprint(deck, now) && !useful.some((o) => o.deck.id === deck.id))
      .map((deck) => ({ deck, kind: 'all' as const, cards: [], count: 0, minutes: 0 })),
  ]
    .map((o): PlanOption => {
      const round = inFinalSprint(o.deck, now) ? (roundInfo(ctx, o.deck) ?? undefined) : undefined;
      return o.kind === 'all' ? { ...o, count: round?.count ?? 0, minutes: round?.minutes ?? 0, round } : { ...o, round };
    })
    .filter((o) => o.count > 0)
    .sort(byPlan(ctx, goal.byDeck));

  const oldestCard = ctx.cards.reduce<Date | undefined>(
    (min, c) => (!min || c.createdAt < min ? c.createdAt : min),
    undefined,
  );
  const backupRef = ctx.settings.lastBackupAt ?? oldestCard;
  const backupDue = !!backupRef && calendarDaysBetween(backupRef, now) >= BACKUP_HINT_DAYS;
  const backupHint = backupDue ? (ctx.settings.lastBackupAt ? 'old' : 'never') : null;

  return {
    hasCards: ctx.cards.length > 0,
    goal,
    // Nothing on offer only because cards wait to be checked is not „geschafft“.
    goalReached: goalReached && (ctx.timeLeftMs === 0 || ctx.resting.size === 0 || options.length > 0),
    reentry: ctx.reentry && !goalReached,
    options,
    outlook: Object.fromEntries(options.map((o) => [o.deck.id, deckOutlook(o.deck, cardsOf(ctx, o.deck.id), now)])),
    week,
    backupHint,
    pendingDrafts: drafts.length,
    pileDecks,
    finalSprint: ctx.decks.some((d) => inFinalSprint(d, now) && options.some((o) => o.deck.id === d.id)),
    withChecked: new Set(ctx.decks.filter((d) => checkedFirst(ctx, d, 1).length > 0).map((d) => d.id)),
    studyCue: ctx.settings.studyCue,
    studyCueElse: ctx.settings.studyCueElse,
    decks: ctx.decks,
  };
}

/* ---------- Abschluss ---------- */

export interface RetentionMetric {
  label: string;
  /** Under which condition the number holds; the start page shows the same day with learning. */
  note: string;
  value: number | null;
}

/** The deck-level number shown before/after a session: recall on the day its curves end. */
export function deckMetric(deck: Deck, cards: Card[], now: Date): RetentionMetric {
  return {
    label: deckExam(deck, now) ? 'Am Klausurtag abrufbar' : `In ${CURVE_DAYS} Tagen abrufbar`,
    note: 'ohne weiteres Lernen',
    value: meanRetention(cards, deckHorizon(deck, now), true),
  };
}

/** What a whole day did for one deck: its value from before the first answer to now. */
export interface DeckDay {
  /** Today's plan still holds something for this deck. */
  open: boolean;
  answered: number;
  minutes: number;
  before: RetentionMetric;
  after: RetentionMetric;
  /** Of the cards learned today. */
  outlook: DeckOutlook;
  /** Cards that were not new, and which of them were not known at some point today. */
  repeated: number;
  forgottenIds: string[];
}

/**
 * The day and not the single round: five minutes of cards that are still being learned move the value up
 * and down by chance, a day shows what learning did.
 */
export async function deckDay(deck: Deck, now = new Date()): Promise<DeckDay> {
  const ctx = await loadDayContext(now);
  const logs = ctx.logsToday.filter((l) => l.deckId === deck.id && l.rating !== Rating.Manual);
  const first = firstAnswers(logs);
  const missed = new Set(logs.filter((l) => l.rating === Rating.Again).map((l) => l.cardId));
  const repeated = [...first.values()].filter((l) => l.state !== State.New).map((l) => l.cardId);
  const forgottenIds = repeated.filter((id) => missed.has(id));
  const cards = cardsOf(ctx, deck.id).filter((c) => !c.suspended);
  const start = new Map(cards.map((c) => [c.id, first.has(c.id) ? { ...c, fsrs: memoryBefore(c.fsrs, first.get(c.id)!) } : c]));
  return {
    open: nextOf(ctx)?.deck.id === deck.id || (dayGoal(ctx).byDeck[deck.id] ?? 0) > 0,
    answered: first.size,
    minutes: shownMinutes(activeTime(logs.map((l) => l.durationMs), ctx.cpm)),
    before: deckMetric(deck, [...start.values()], now),
    after: deckMetric(deck, cards, now),
    outlook: deckOutlook(deck, cards.filter((c) => first.has(c.id)), now),
    repeated: repeated.length,
    forgottenIds,
  };
}

/** Tomorrow's recommendation, worked out the same way as today's. */
export async function tomorrowPreview(now = new Date()): Promise<DayGoal> {
  const ctx = await loadDayContext(now);
  const dailyMinutes = comingMinutes(ctx.settings, now);
  const goal = dailyGoal(dailyMinutes, ctx.cpm);
  return dayGoal({
    ...ctx,
    now: addDays(learningDayStart(now), 1),
    logsToday: [],
    activeMsToday: 0,
    settings: { ...ctx.settings, dailyMinutes },
    goal,
    timeLeftMs: goalTimeLeft(dailyMinutes, 0),
    newAllowed: newCardsPerDay(goal),
    reentry: false,
    goodToday: new Set(),
    checked: [],
    resting: new Set(),
  });
}

export async function weekNow(now = new Date()): Promise<Week> {
  return weekOf(await loadDayContext(now));
}

/** After a block: is there more of today's goal? The same deck the start page would put in front. */
export async function nextGoalBlock(now = new Date()): Promise<PlanOption | null> {
  return nextOf(await loadDayContext(now));
}

function nextOf(ctx: DayContext): PlanOption | null {
  const { byDeck } = dayGoal(ctx);
  return ctx.decks.flatMap((deck) => goalOption(ctx, deck, byDeck) ?? []).sort(byPlan(ctx, byDeck))[0] ?? null;
}

let forecastCache: { key: string; value: Forecast | null } | null = null;

/**
 * Predicted recall on the next exam day, with the planned daily minutes and without (dashboard).
 * A simulation – cached until reviews, cards or the daily minutes change.
 */
export async function nextExamForecast(deckId: string, now = new Date()): Promise<Forecast | null> {
  const ctx = await loadDayContext(now);
  const deck = ctx.decks.find((d) => d.id === deckId);
  const counted = ctx.cards.map((c) => (c.suspended ? 0 : c.deckId === deckId ? c.weight : 4)).join('');
  const key = [deckId, deck?.examDate, Math.floor(now.getTime() / 60_000), counted, ctx.cpm, ctx.activeMsToday, ctx.logsToday.length, ctx.settings.dailyMinutes, ctx.settings.fsrsWeights].join(':');
  if (forecastCache?.key === key) return forecastCache.value;
  const input = deck ? forecastInput(ctx, deck, ctx.settings.dailyMinutes) : null;
  // The simulation runs off the main thread.
  const value = input ? (await inForecastWorker([input], ctx.settings.fsrsWeights))?.[0] ?? null : null;
  forecastCache = { key, value };
  return value;
}

function inForecastWorker(inputs: ForecastInput[], weights?: number[], signal?: AbortSignal): Promise<Forecast[] | null> {
  return inputs.length ? askWorker<Forecast[]>({ inputs, weights }, signal) : Promise.resolve([]);
}

function askWorker<T>(job: ForecastJob, signal?: AbortSignal): Promise<T | null> {
  if (signal?.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    const w = new Worker(new URL('./forecast.worker.ts', import.meta.url), { type: 'module' });
    const cancel = () => done(null);
    const done = (v: T | null) => {
      signal?.removeEventListener('abort', cancel);
      w.terminate();
      resolve(v);
    };
    signal?.addEventListener('abort', cancel);
    w.onmessage = (e: MessageEvent<T | null>) => done(e.data);
    w.onerror = cancel;
    w.postMessage(job);
  }).catch(() => null);
}

export interface ExamForecast extends Forecast {
  deck: Deck;
  days: number;
}

/** One deck's share of the daily time, estimated from its share of active cards. */
export function forecastInput(ctx: DayContext, deck: Deck, dailyMinutes: number): ForecastInput | null {
  const exam = deckExam(deck, ctx.now);
  if (!exam) return null;
  const goal = dailyGoal(dailyMinutes, ctx.cpm);
  const activeTotal = ctx.cards.filter((c) => !c.suspended).length || 1;
  const cards = cardsOf(ctx, deck.id);
  const share = cards.filter((c) => !c.suspended).length / activeTotal;
  if (share === 0) return null;
  // Conservative: on average 5 of 7 days are learning days (Wochenrhythmus), not every day.
  const perDay = Math.max(1, Math.round(((goal * WEEK_TARGET_DAYS) / 7) * share));
  // what is left of today's goal, in cards (the goal itself is time)
  const todayRemaining = Math.max(0, Math.round((goalTimeLeft(dailyMinutes, ctx.activeMsToday) / 60_000) * ctx.cpm * share));
  return { cards, now: ctx.now, exam, perDay, todayRemaining, msPerAnswer: 60_000 / ctx.cpm };
}

export interface TimeAdvice extends Advice {
  /** Expected recall with the recommended minutes, per deck with an exam. */
  byDeck: Record<string, number>;
  /** … over all of them, with the recommended and with the chosen minutes. */
  recall: number;
  now: number;
  /** Minutes per learning day lately. */
  usual: number | null;
}

/** The minutes a day that are needed for the coming exams (core/advice). */
export async function timeAdvice(ctx: DayContext, signal?: AbortSignal): Promise<TimeAdvice | null> {
  const chosen = clampDailyMinutes(ctx.settings.dailyMinutes);
  const options = [...new Set([chosen, ...Array.from({ length: (DAILY_MINUTES_MAX - DAILY_MINUTES_MIN) / 5 + 1 }, (_, i) => DAILY_MINUTES_MIN + i * 5)])];
  const decks = ctx.decks.flatMap((deck) => {
    const inputs = options.map((m) => [m, forecastInput(ctx, deck, m)] as const);
    if (!inputs[0]![1]) return [];
    return [{ id: deck.id, cards: inputs[0]![1].cards.filter((c) => !c.suspended).length, byMinutes: Object.fromEntries(inputs) as Record<number, ForecastInput> }];
  });
  if (!decks.length) return null;
  const usual = usualMinutes(await logsSince(learningDayStart(addDays(ctx.now, -USUAL_DAYS)), ctx.now), ctx.now, ctx.cpm);
  const r = await askWorker<Advice & { perDeck: number[]; recall: number; now: number }>(
    { advise: { decks, usual, minutes: chosen }, weights: ctx.settings.fsrsWeights },
    signal,
  );
  if (!r || (!r.enough && r.minutes <= chosen)) return null; // more would help, but first the chosen minutes have to be learned
  const { perDeck, ...rest } = r;
  return { ...rest, usual, byDeck: Object.fromEntries(decks.map((d, i) => [d.id, perDeck[i]!])) };
}

export async function examForecasts(ctx: DayContext, minutes: number, signal: AbortSignal): Promise<ExamForecast[]> {
  const plans = ctx.decks.flatMap((deck) => {
    const input = forecastInput(ctx, deck, minutes);
    return input ? [{ deck, input }] : [];
  });
  const values = await inForecastWorker(plans.map((p) => p.input), ctx.settings.fsrsWeights, signal);
  if (!values?.length) return [];
  return plans.map(({ deck, input }, i) => ({
    deck,
    days: Math.max(0, calendarDaysBetween(ctx.now, input.exam)),
    ...values[i]!,
  })).sort((a, b) => a.days - b.days);
}
