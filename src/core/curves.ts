import { addDays, DAY_MS } from './time';
import { isNew, retrievability, scheduler } from './scheduler';
import type { Card } from './types';

/** One forgetting curve: from the last review, where recall is 100 %, to the last day shown. */
export interface Curve {
  /** Days from today to the last review, 0 or less. */
  start: number;
  /** Days from today to the last day shown. */
  end: number;
  /** Recall along the way, closer together at the start, where forgetting is fastest. */
  recall: number[];
}

/** Days shown when there is no exam to look ahead to. */
export const CURVE_DAYS = 30;
const MAX_CURVES = 18;
const STEPS = 32;
const at = (k: number, steps: number) => (k / steps) ** 2;

type CurveCard = Pick<Card, 'fsrs' | 'suspended'>;

const curve = (start: number, end: number, recallAt: (day: number) => number): Curve => ({
  start,
  end,
  recall: Array.from({ length: STEPS + 1 }, (_, k) => recallAt(start + (end - start) * at(k, STEPS))),
});

/**
 * The real forgetting curves of a deck (ts-fsrs), each from its last review on, if nothing were
 * repeated until `end`. For many cards an even sample from „fades fastest“ to „holds longest“, so the
 * picture stays true. Unlearned cards have no curve yet.
 */
export function forgettingCurves(cards: readonly CurveCard[], now: Date, end: Date = addDays(now, CURVE_DAYS)): Curve[] {
  const learned = cards
    .filter((c) => !c.suspended && !isNew(c.fsrs) && c.fsrs.last_review)
    .map((c) => ({ c, last: retrievability(c.fsrs, end) }))
    .sort((a, b) => a.last - b.last);
  const n = Math.min(MAX_CURVES, learned.length);
  const day = (d: Date) => (d.getTime() - now.getTime()) / DAY_MS;
  return Array.from({ length: n }, (_, i) => {
    const { c } = learned[n === 1 ? 0 : Math.round((i * (learned.length - 1)) / (n - 1))]!;
    const start = Math.min(0, day(new Date(c.fsrs.last_review!)));
    return curve(start, day(end), (d) => retrievability(c.fsrs, new Date(now.getTime() + d * DAY_MS)));
  });
}

/** The past never takes more than this share of the width: the way to the exam is what matters. */
const MAX_PAST = 0.5;

/** Where today stands between the earliest beginning and the end, 0–1. One time scale, unless the past is longer than the way ahead. */
export function todayAt(curves: readonly Curve[]): number {
  const past = Math.max(0, ...curves.map((c) => -c.start));
  const ahead = Math.max(0, ...curves.map((c) => c.end));
  return past === 0 ? 0 : Math.min(MAX_PAST, past / (past + ahead));
}

/**
 * Path in a 100 × 100 box, always from 100 % recall (top) down to 0 %: the same height means the
 * same in every deck, before and after a round. `all`: the curves that share the picture.
 */
export function curvePath(c: Curve, all: readonly Curve[] = [c]): string {
  const past = Math.max(0, ...all.map((o) => -o.start));
  const today = todayAt(all);
  const x = (day: number) => (day < 0 ? today * (1 + day / past) : today + (1 - today) * (day / c.end));
  return c.recall
    .map((r, k) => `${k ? 'L' : 'M'}${(x(c.start + (c.end - c.start) * at(k, STEPS)) * 100).toFixed(2)} ${((1 - r) * 100).toFixed(2)}`)
    .join('');
}

/** A curve for a given stability (days until recall drops to 90 %) – for the first start, before there are cards. */
export function exampleCurve(stability: number): Curve {
  return curve(0, CURVE_DAYS, (d) => scheduler.forgetting_curve(d, stability));
}
