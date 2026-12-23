import { addDays } from './time';
import { isNew, retrievability, scheduler } from './scheduler';
import type { Card } from './types';

/** One forgetting curve: recall probability from today (first value) to the last day shown. */
export type Curve = number[];

/** Days shown when there is no exam to look ahead to. */
export const CURVE_DAYS = 30;
const MAX_CURVES = 18;
const STEPS = 24;
/** Points sit closer together at the start, where forgetting is fastest. */
const at = (k: number, steps: number) => (k / steps) ** 2;

type CurveCard = Pick<Card, 'fsrs' | 'suspended'>;

/**
 * The real forgetting curves of a deck (ts-fsrs), if nothing were repeated until `end`. For many
 * cards an even sample from „fades fastest“ to „holds longest“, so the picture stays true.
 * Unlearned cards have no curve yet.
 */
export function forgettingCurves(cards: readonly CurveCard[], now: Date, end: Date = addDays(now, CURVE_DAYS)): Curve[] {
  const learned = cards
    .filter((c) => !c.suspended && !isNew(c.fsrs))
    .map((c) => ({ c, last: retrievability(c.fsrs, end) }))
    .sort((a, b) => a.last - b.last);
  const n = Math.min(MAX_CURVES, learned.length);
  const span = end.getTime() - now.getTime();
  return Array.from({ length: n }, (_, i) => {
    const { c } = learned[n === 1 ? 0 : Math.round((i * (learned.length - 1)) / (n - 1))]!;
    return Array.from({ length: STEPS + 1 }, (_, k) => retrievability(c.fsrs, new Date(now.getTime() + span * at(k, STEPS))));
  });
}

/**
 * Path in a 100 × 100 box, always from 100 % recall (top) down to 0 %: the same height means the
 * same in every deck, before and after a round.
 */
export function curvePath(curve: Curve): string {
  return curve.map((r, i) => `${i ? 'L' : 'M'}${(at(i, curve.length - 1) * 100).toFixed(2)} ${((1 - r) * 100).toFixed(2)}`).join('');
}

/** A curve for a given stability (days until recall drops to 90 %) – for the first start, before there are cards. */
export function exampleCurve(stability: number): Curve {
  return Array.from({ length: STEPS + 1 }, (_, k) => scheduler.forgetting_curve(CURVE_DAYS * at(k, STEPS), stability));
}
