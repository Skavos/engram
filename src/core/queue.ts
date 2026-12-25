import { addDays } from './time';
import { isDue, isNew, isShortTerm, retrievability, State } from './scheduler';
import { examGain, isFinalSprint, orderByExamPriority, orderFinalSprint, urgentWeight3 } from './priority';
import { orderReentry, REENTRY_WARMUP } from './reentry';
import { layoutSession, topicBlocks } from './session';
import { siblingsLast, spaceSiblings } from './siblings';
import type { SchedCard } from './types';

export type QueueMode = 'normal' | 'exam' | 'final' | 'reentry';

export function isActive(c: Pick<SchedCard, 'suspended'>): boolean {
  return !c.suspended;
}

/** Due + new, not suspended. */
export function eligibleCards<C extends SchedCard>(cards: readonly C[], now: Date): C[] {
  return cards.filter((c) => isActive(c) && (isNew(c.fsrs) || isDue(c.fsrs, now)));
}

const byCreated = (a: SchedCard, b: SchedCard) => a.createdAt.getTime() - b.createdAt.getTime();
const byDue = (a: SchedCard, b: SchedCard) => a.fsrs.due.getTime() - b.fsrs.due.getTime() || byCreated(a, b);
const byWeightThenCreated = (a: SchedCard, b: SchedCard) => b.weight - a.weight || byCreated(a, b);

/** Plain FSRS due order: due cards oldest first, then new cards in creation order. */
export function orderByDue<C extends SchedCard>(cards: readonly C[], now: Date): C[] {
  const due = cards.filter((c) => isDue(c.fsrs, now)).sort(byDue);
  const news = cards.filter((c) => isNew(c.fsrs)).sort(byCreated);
  return [...due, ...news];
}

export interface DayQueueInput<C extends SchedCard> {
  cards: readonly C[];
  now: Date;
  /** Exam moment of the deck, null if none or already past. */
  exam: Date | null;
  reentry: boolean;
  /** Max cards in this queue (remaining daily goal). */
  limit: number;
  /** New cards still allowed today (ignored when an exam date drives priority). */
  newAllowed: number;
  /** Realistic cards per day, for the weight-3 deadline. */
  dailyTarget: number;
  /** Cards that already have their place in the round; new ones among them count for its half. */
  taken?: readonly C[];
}

/**
 * §3.6: at most half of a round is new as long as known cards are waiting. By gain alone the first weeks
 * before an exam were rounds of nearly only new cards, and too hard. Otherwise the order stays.
 * `urgent` cards are exempt.
 */
export function halfNew<C extends SchedCard>(ordered: readonly C[], opts: { urgent?: readonly C[]; taken?: readonly C[] } = {}): C[] {
  const urgent = new Set(opts.urgent?.map((c) => c.id));
  const place = new Map(ordered.map((c, i) => [c.id, i] as const));
  const news = ordered.filter((c) => isNew(c.fsrs));
  const known = ordered.filter((c) => !isNew(c.fsrs));
  let total = opts.taken?.length ?? 0;
  let fresh = opts.taken?.filter((c) => isNew(c.fsrs)).length ?? 0;
  const out: C[] = [];
  for (let n = 0, k = 0; out.length < ordered.length; total++) {
    const next = news[n];
    const other = known[k];
    const itsTurn = next && (!other || (place.get(next.id)! < place.get(other.id)! && (urgent.has(next.id) || 2 * (fresh + 1) <= total + 1)));
    if (itsTurn) {
      out.push(next);
      n++;
      fresh++;
    } else {
      out.push(other!);
      k++;
    }
  }
  return out;
}

/** Priority order for today, before session layout. */
export function orderForToday<C extends SchedCard>(input: DayQueueInput<C>): { ordered: C[]; mode: QueueMode } {
  const { now, exam, reentry } = input;
  const candidates = eligibleCards(input.cards, now);
  const due = candidates.filter((c) => !isNew(c.fsrs));
  const news = candidates.filter((c) => isNew(c.fsrs));

  if (exam && isFinalSprint(now, exam)) {
    return { ordered: orderFinalSprint(input.cards, now, exam), mode: 'final' };
  }
  if (exam && exam.getTime() > now.getTime()) {
    const byGain = orderByExamPriority(candidates, now, exam, { dailyTarget: input.dailyTarget });
    if (!reentry) return { ordered: byGain, mode: 'exam' };
    const warm = orderReentry(due, now).slice(0, REENTRY_WARMUP);
    const warmIds = new Set(warm.map((c) => c.id));
    return { ordered: [...warm, ...byGain.filter((c) => !warmIds.has(c.id))], mode: 'reentry' };
  }

  const freshNew = news.sort(byWeightThenCreated).slice(0, Math.max(0, input.newAllowed));
  if (reentry) return { ordered: [...orderReentry(due, now), ...freshNew], mode: 'reentry' };
  return { ordered: [...due.sort(byDue), ...freshNew], mode: 'normal' };
}

/** §3.4 + §3.6: today's queue – only the current goal, never the whole backlog. */
export function buildDayQueue<C extends SchedCard>(input: DayQueueInput<C>): { cards: C[]; mode: QueueMode } {
  const { ordered, mode } = orderForToday(input);
  // Re-entry keeps its own order (§3.5); otherwise one card per note comes first.
  const order = mode === 'reentry' ? ordered : siblingsLast(ordered);
  // The final sprint takes whatever helps most (§3.3).
  const urgent = input.exam ? urgentWeight3(ordered, input.now, input.exam, input) : [];
  const picked = (mode === 'final' ? order : halfNew(order, { urgent, taken: input.taken })).slice(0, Math.max(0, input.limit));
  return { cards: layoutSession(picked, input.now, { warmup: mode !== 'reentry', keepOrder: mode === 'reentry' }), mode };
}

/* ---------- §3.7 Extra rounds ---------- */

export const EXTRA_ROUND_SIZE = 10;
export const EXTRA_SOON_DAYS = 7;
/** A review at R above this adds very little, so such cards wait for a better moment. */
export const EXTRA_MAX_R = 0.95;
export const NOTHING_LEFT_TEXT = 'Für heute ist alles Wichtige erledigt. Neue Karten erstellen?';

export interface ExtraRoundInput<C extends SchedCard> {
  cards: readonly C[];
  now: Date;
  exam: Date | null;
  /** Cards already rated Good or Easy today. */
  doneToday: ReadonlySet<string>;
  size?: number;
}

/**
 * Extra round of 10 – in the final sprint before an exam the final-sprint order applies
 * instead (cards may come back the same day). Otherwise: (1) due cards that did not fit the goal, (2) new cards
 * (by gain with exam date, else by weight), (3) soon-due cards, lowest R first.
 */
export function buildExtraRound<C extends SchedCard>(input: ExtraRoundInput<C>): C[] {
  const { now, doneToday } = input;
  const size = input.size ?? EXTRA_ROUND_SIZE;
  const exam = input.exam && input.exam.getTime() > now.getTime() ? input.exam : null;
  if (exam && isFinalSprint(now, exam)) {
    return spaceSiblings(siblingsLast(orderFinalSprint(input.cards, now, exam)).slice(0, size));
  }
  const pool = input.cards.filter((c) => isActive(c) && !doneToday.has(c.id));
  const r = (c: C) => retrievability(c.fsrs, now);
  const worthIt = (c: C) => isShortTerm(c.fsrs) || r(c) <= EXTRA_MAX_R;

  const gains = new Map<string, number>();
  const gainOf = (c: C) => {
    if (!exam) return 0;
    let g = gains.get(c.id);
    if (g === undefined) gains.set(c.id, (g = examGain(c, now, exam)));
    return g;
  };
  const byGain = (a: C, b: C) => gainOf(b) - gainOf(a) || byCreated(a, b);

  const due = pool.filter((c) => isDue(c.fsrs, now) && worthIt(c)).sort(exam ? byGain : byDue);

  const newSorted = pool.filter((c) => isNew(c.fsrs)).sort(exam ? byGain : byWeightThenCreated);
  const { blocks, rest } = topicBlocks(newSorted);
  const news = [...blocks.flat(), ...rest];

  const soonLimit = addDays(now, EXTRA_SOON_DAYS).getTime();
  const soon = pool
    .filter(
      (c) =>
        c.fsrs.state === State.Review &&
        !isDue(c.fsrs, now) &&
        c.fsrs.due.getTime() <= soonLimit &&
        worthIt(c),
    )
    .sort((a, b) => r(a) - r(b));

  // Per group, so the order of §3.7 stays: due before new before soon.
  return spaceSiblings([...siblingsLast(due), ...siblingsLast(news), ...siblingsLast(soon)].slice(0, size));
}

/* ---------- §10 „Alle durchgehen“ ---------- */

export interface FullRoundInput<C extends SchedCard> {
  cards: readonly C[];
  now: Date;
  /** Start of a round already under way: cards reviewed since then are done … */
  since?: Date;
  /** … except those last answered „Noch nicht“. */
  missed?: ReadonlySet<string>;
}

/**
 * The whole deck once, because the learner wants to – no matter what is due or already safe.
 * Shakiest cards first, so stopping early costs the least.
 */
export function buildFullRound<C extends SchedCard>({ cards, now, since, missed }: FullRoundInput<C>): C[] {
  const seen = (c: C) => !!since && !!c.fsrs.last_review && new Date(c.fsrs.last_review) >= since && !missed?.has(c.id);
  const r = new Map(cards.map((c) => [c.id, isNew(c.fsrs) ? 0 : retrievability(c.fsrs, now)] as const));
  const open = cards.filter((c) => isActive(c) && !seen(c)).sort((a, b) => r.get(a.id)! - r.get(b.id)! || byCreated(a, b));
  return layoutSession(open, now, { warmup: open.length === cards.filter(isActive).length });
}
