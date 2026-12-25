import { createRng } from './rng';
import { DEFAULT_CARDS_PER_MINUTE } from './goal';
import { addDays, addMs, learningDayStart } from './time';
import type { Grade } from './scheduler';
import { rate, Rating } from './scheduler';
import { MAX_SEEN } from './session';
import { isFinalSprint, orderByExamPriority, orderFinalSprint, ratingDistribution, urgentWeight3 } from './priority';
import { eligibleCards, halfNew } from './queue';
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
  msPerAnswer?: number;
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
  const msPerAnswer = input.msPerAnswer ?? 60_000 / DEFAULT_CARDS_PER_MINUTE;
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
      let capacity = d === 0 ? input.todayRemaining : perDay;
      if (capacity <= 0) continue;
      const stop = Math.min(exam.getTime(), addDays(learningDayStart(t), 1).getTime());
      // Normal days: one pass over the due cards. Final sprint: a pass every hour
      // (cards may come back the same day) until the day's amount is used up.
      for (let pass = 0, tp = t; pass < 16 && capacity > 0; pass++, tp = addMs(tp, 3600_000)) {
        if (tp.getTime() >= stop) break;
        const final = isFinalSprint(tp, exam);
        if (!final && pass > 0) break;
        const open = eligibleCards(local, tp);
        const ordered = final
          ? orderFinalSprint(local, tp, exam)
          : halfNew(orderByExamPriority(open, tp, exam, { dailyTarget: perDay }), { urgent: urgentWeight3(open, tp, exam, { dailyTarget: perDay }) });
        let k = 0;
        for (const c of ordered) {
          // A missed card comes back in the same round until it is known (core/session), which takes time too.
          for (let seen = 0; seen < MAX_SEEN && capacity > 0; seen++) {
            const tt = addMs(tp, ++k * msPerAnswer + seen * 60_000);
            if (tt.getTime() >= stop) break;
            const grade = sampleGrade(c, tt, rng);
            c.fsrs = rate(c.fsrs, grade, tt).card;
            capacity--;
            if (grade !== Rating.Again) break;
          }
          if (capacity <= 0) break;
        }
      }
    }
    total += meanRetention(local, exam, true) ?? 0;
  }
  return { withPlan: total / seeds.length, withoutReview };
}

function sampleGrade(c: SchedCard, at: Date, rng: () => number): Grade {
  const dist = ratingDistribution(c.fsrs, at);
  let u = rng();
  for (const [g, p] of dist) {
    if (u < p) return g;
    u -= p;
  }
  return dist.at(-1)![0];
}
