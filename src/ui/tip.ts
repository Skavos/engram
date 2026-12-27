import { inFinalSprint, loadDayContext, timeAdvice, type DayContext } from './plan';
import { whyOf } from '../db/repo';
import { learningDayKey, learningDaysBetween } from '../core/time';

/**
 * One recommendation for the start page: more minutes a day, or cards worth rewording – whatever stands
 * in the way of the exam. It is worked out in the background and shown the next time the page opens, so
 * nothing pops up while one is about to start. Once answered, it is quiet for two weeks.
 */
export type Tip = { kind: 'time'; from: number; minutes: number; more: number } | { kind: 'cards'; deckId: string; count: number };

const KEY = 'engram.tip';
const QUIET_DAYS = 14;
/** Below this many points a longer day is not worth a line. */
const WORTH_ASKING = 3;
/** Who does not reach the chosen minutes is not helped by a higher number. */
const REACHED = 0.8;

interface Stored {
  /** When it was worked out (or found that there is none). */
  at?: string;
  tip?: Tip;
  answered?: string;
  /** The two kinds take turns if there is reason for both. */
  last?: Tip['kind'];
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

/** The tip to show now; only a fresh one that still fits the chosen minutes and the decks there are. */
export function openTip({ decks, dailyMinutes }: { decks: ReadonlyArray<{ id: string }>; dailyMinutes: number }, now = new Date()): Tip | null {
  const s = read();
  if (!s.tip || !s.at || quiet(s, now) || learningDaysBetween(new Date(s.at), now) > 1) return null;
  if (s.tip.kind === 'time') return s.tip.from === dailyMinutes ? s.tip : null;
  const { deckId } = s.tip;
  return decks.some((d) => d.id === deckId) ? s.tip : null;
}

export function answerTip(kind: Tip['kind'], now = new Date()): void {
  write({ answered: now.toISOString(), last: kind });
}

/** Once a learning day, in the background. */
export async function findTip(now = new Date()): Promise<void> {
  const s = read();
  if (quiet(s, now) || (s.at && learningDayKey(new Date(s.at)) === learningDayKey(now))) return;
  const ctx = await loadDayContext(now);
  if (ctx.reentry || ctx.decks.some((d) => inFinalSprint(d, now))) return;
  const found = (await Promise.all([timeTip(ctx), cardsTip(ctx)])).filter((t) => !!t);
  write({ at: now.toISOString(), tip: found.find((t) => t.kind !== s.last) ?? found[0], answered: s.answered, last: s.last });
}

async function timeTip(ctx: DayContext): Promise<Tip | null> {
  const from = ctx.settings.dailyMinutes;
  const advice = await timeAdvice(ctx);
  if (!advice || advice.minutes <= from || advice.usual === null || advice.usual < from * REACHED) return null;
  const more = Math.round(advice.recall * 100) - Math.round(advice.now * 100);
  return more >= WORTH_ASKING ? { kind: 'time', from, minutes: advice.minutes, more } : null;
}

async function cardsTip(ctx: DayContext): Promise<Tip | null> {
  const found = await Promise.all(ctx.decks.map(async ({ id }) => ({ id, why: await whyOf(id, ctx.now) })));
  const worst = found
    .filter(({ why }) => why.tough.length > 0 && (why.verdict === 'cards' || why.verdict === 'topic'))
    .sort((a, b) => b.why.tough.length - a.why.tough.length)[0];
  return worst ? { kind: 'cards', deckId: worst.id, count: worst.why.tough.length } : null;
}
