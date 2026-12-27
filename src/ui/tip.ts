import { inFinalSprint, loadDayContext, timeAdvice, type DayContext } from './plan';
import { getSettings, whyOf } from '../db/repo';
import { learningDayKey, learningDaysBetween } from '../core/time';
import { noteMinutes, setsItself, workedOutToday } from './amount';

/**
 * One recommendation for the start page: cards worth rewording, because they do not stick. It is worked
 * out in the background and shown the next time the page opens, so nothing pops up while one is about to
 * start. Once answered, it is quiet for two weeks.
 */
export interface Tip {
  deckId: string;
  count: number;
}

const KEY = 'engram.tip';
const QUIET_DAYS = 14;

interface Stored {
  /** When it was worked out (or found that there is none). */
  at?: string;
  tip?: Tip;
  answered?: string;
}

function read(): Stored {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Stored | null) ?? {};
  } catch {
    return {};
  }
}

function write(s: Stored): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* then it is worked out again */
  }
}

const quiet = (s: Stored, now: Date) => !!s.answered && learningDaysBetween(new Date(s.answered), now) < QUIET_DAYS;

/** The tip to show now; only a fresh one for a deck that is still there. */
export function openTip(decks: ReadonlyArray<{ id: string }>, now = new Date()): Tip | null {
  const s = read();
  if (!s.tip || !s.at || quiet(s, now) || learningDaysBetween(new Date(s.at), now) > 1) return null;
  const { deckId } = s.tip;
  return decks.some((d) => d.id === deckId) ? s.tip : null;
}

export function answerTip(now = new Date()): void {
  write({ answered: now.toISOString() });
}

let working: Promise<void> | null = null;

/** Once a learning day: the minutes for the next one. Whoever announces tomorrow waits for this first. */
export function lookAtTomorrow(now = new Date()): Promise<void> {
  return (working ??= (async () => {
    if (workedOutToday(now) || !setsItself(await getSettings())) return;
    const ctx = await loadDayContext(now);
    noteMinutes(ctx.settings, (await timeAdvice(ctx))?.minutes ?? null, now);
  })().finally(() => (working = null)));
}

/** Once a learning day, in the background: the minutes for the next day, and whether cards do not stick. */
export async function lookAhead(now = new Date()): Promise<void> {
  await lookAtTomorrow(now);
  const s = read();
  if (quiet(s, now) || (s.at && learningDayKey(new Date(s.at)) === learningDayKey(now))) return;
  const ctx = await loadDayContext(now);
  if (!ctx.reentry && !ctx.decks.some((d) => inFinalSprint(d, now))) write({ ...s, at: now.toISOString(), tip: await cardsTip(ctx) });
}

async function cardsTip(ctx: DayContext): Promise<Tip | undefined> {
  const found = await Promise.all(ctx.decks.map(async ({ id }) => ({ id, why: await whyOf(id, ctx.now) })));
  const worst = found
    .filter(({ why }) => why.tough.length > 0 && (why.verdict === 'cards' || why.verdict === 'topic'))
    .sort((a, b) => b.why.tough.length - a.why.tough.length)[0];
  return worst && { deckId: worst.id, count: worst.why.tough.length };
}
