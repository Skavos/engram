import { addDays } from './time';
import { isNew, retrievability, scheduler } from './scheduler';
import type { Card } from './types';

/** One forgetting curve: recall from the last review (first value, 100 %) to the last day shown. */
export type Curve = number[];

/** Days shown when there is no exam to look ahead to. */
export const CURVE_DAYS = 30;
/** Enough to show the spread, few enough to stay single lines. */
const MAX_CURVES = 12;
const STEPS = 32;
/** Points sit closer together at the start, where forgetting is fastest. */
const at = (k: number, steps: number) => (k / steps) ** 2;

type CurveCard = Pick<Card, 'fsrs' | 'suspended'>;

/**
 * The real forgetting curves of a deck (ts-fsrs), each from its own last review on, if nothing were
 * repeated until `end`. For many cards an even sample from „fades fastest“ to „holds longest“, so the
 * picture stays true. Unlearned cards have no curve yet.
 */
export function forgettingCurves(cards: readonly CurveCard[], now: Date, end: Date = addDays(now, CURVE_DAYS)): Curve[] {
  return sample(cards, end).map((c) => curveOf(c, end));
}

/**
 * The curves of the cards of a round, before and after, card by card in the same order. No line before
 * for a card that was new – or that turned out to be forgotten: whatever had been expected of it, it was
 * gone. The round brought it back, so its line comes up from the bottom instead of falling.
 */
export function roundCurves<C extends CurveCard & Pick<Card, 'id'>>(
  before: ReadonlyMap<string, CurveCard>,
  after: readonly C[],
  forgotten: ReadonlySet<string>,
  now: Date,
  end: Date = addDays(now, CURVE_DAYS),
): { before: Array<Curve | null>; after: Curve[] } {
  const shown = sample(after, end);
  return {
    before: shown.map((c) => {
      const was = before.get(c.id);
      return !was || forgotten.has(c.id) || isNew(was.fsrs) || !was.fsrs.last_review ? null : curveOf(was, end);
    }),
    after: shown.map((c) => curveOf(c, end)),
  };
}

function sample<C extends CurveCard>(cards: readonly C[], end: Date): C[] {
  const learned = cards
    .filter((c) => !c.suspended && !isNew(c.fsrs) && c.fsrs.last_review)
    .map((c) => ({ c, last: retrievability(c.fsrs, end) }))
    .sort((a, b) => a.last - b.last);
  const n = Math.min(MAX_CURVES, learned.length);
  return Array.from({ length: n }, (_, i) => learned[n === 1 ? 0 : Math.round((i * (learned.length - 1)) / (n - 1))]!.c);
}

function curveOf(c: CurveCard, end: Date): Curve {
  const start = new Date(c.fsrs.last_review!).getTime();
  return Array.from({ length: STEPS + 1 }, (_, k) => retrievability(c.fsrs, new Date(start + (end.getTime() - start) * at(k, STEPS))));
}

/**
 * Bottom of the picture: 30 % recall. Nearly every card ends above it, so the same height means the
 * same in every deck; only when something fades further does the scale reach down to it.
 */
export function curveFloor(curves: readonly Curve[]): number {
  return Math.min(0.3, ...curves.flat());
}

/**
 * Path in a 100 × 100 box, from 100 % recall (top) down to `floor`. All begin in the same corner: when a card was last
 * learned differs from card to card, that it was at 100 % then does not.
 */
export function curvePath(curve: Curve, floor: number): string {
  return curve.map((r, i) => `${i ? 'L' : 'M'}${(at(i, curve.length - 1) * 100).toFixed(2)} ${(((1 - r) / (1 - floor)) * 100).toFixed(2)}`).join('');
}

/** A curve for a given stability (days until recall drops to 90 %) – for the first start, before there are cards. */
export function exampleCurve(stability: number): Curve {
  return Array.from({ length: STEPS + 1 }, (_, k) => scheduler.forgetting_curve(CURVE_DAYS * at(k, STEPS), stability));
}
