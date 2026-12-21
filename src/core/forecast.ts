import { createRng } from './rng';
import { addDays, addMs } from './time';
import { rate } from './scheduler';
import { isFinalSprint, orderByExamPriority, orderFinalSprint, ratingDistribution } from './priority';
import { eligibleCards } from './queue';
import { meanRetention } from './stats';
import type { SchedCard } from './types';

export interface ForecastInput {
  cards: readonly SchedCard[];
  now: Date;
  exam: Date;
  /** Cards per day for this deck from tomorrow on. */
  perDay: number;
  /** Cards still possible today. */
  todayRemaining: number;
  seeds?: readonly number[];
}

export interface Forecast {
  /** Expected weighted recall on exam day with this daily amount. */
  withPlan: number;
  /** … if nothing is reviewed any more. */
  withoutReview: number;
}

/**
 * Phase 2 live forecast: simulate the remaining days with the real priority order;
 * outcomes are sampled from FSRS' own predictions. Averaged over a few fixed seeds,
 * so the number is deterministic.
 */
export function forecastExamRecall(input: ForecastInput): Forecast {
  const { now, exam, perDay } = input;
  const active = input.cards.filter((c) => !c.suspended);
  const withoutReview = meanRetention(active, exam, true) ?? 0;
  const seeds = input.seeds ?? [11, 23, 37];
  let total = 0;

  for (const seed of seeds) {
    const rng = createRng(seed);
    const local: SchedCard[] = active.map((c) => ({ ...c }));
    for (let d = 0; ; d++) {
      const t = addDays(now, d);
      if (t.getTime() >= exam.getTime()) break;
      const capacity = d === 0 ? input.todayRemaining : perDay;
      if (capacity <= 0) continue;
      const ordered = isFinalSprint(t, exam)
        ? orderFinalSprint(local, t, exam)
        : orderByExamPriority(eligibleCards(local, t), t, exam, { dailyTarget: perDay });
      ordered.slice(0, capacity).forEach((c, k) => {
        const tt = addMs(t, k * 7_500);
        let u = rng();
        let grade = ratingDistribution(c.fsrs, tt).at(-1)![0];
        for (const [g, p] of ratingDistribution(c.fsrs, tt)) {
          if (u < p) {
            grade = g;
            break;
          }
          u -= p;
        }
        c.fsrs = rate(c.fsrs, grade, tt).card;
      });
    }
    total += meanRetention(local, exam, true) ?? 0;
  }
  return { withPlan: total / seeds.length, withoutReview };
}
