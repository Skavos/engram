import { activeTime } from './goal';
import { isNew, Rating, REQUEST_RETENTION, State } from './scheduler';
import { addDays, learningDayKey, learningDayStart, learningDaysBetween } from './time';
import type { Card, ReviewLogEntry } from './types';

/**
 * „Lernbilanz“ (UX-Leitfaden §7): a few honest numbers from the own review log, all local.
 * They show competence (self-determination theory) and expose the fluency illusion: how often
 * is a due card really recalled – compared with what FSRS aims for?
 */
export const BALANCE_DAYS = 28;
/** Below this many reviews the recall rate is mostly noise. */
export const MIN_RECALL_SAMPLES = 30;
/** Recall within target ± this counts as well calibrated. */
export const RECALL_TOLERANCE = 0.03;

export type RecallVerdict = 'low' | 'ok' | 'high';

export interface LearningBalance {
  /** Recall on reviews of learned cards (state Review), last 4 weeks. */
  recall: { rate: number; n: number; target: number; verdict: RecallVerdict } | null;
  /** Learning days per week, averaged over the weeks the log covers (max 4). Null under a week. */
  daysPerWeek: number | null;
  /** Mean learning minutes per learning day. */
  minutesPerDay: number | null;
  /** Share of learned, active cards that keep slipping. */
  leechShare: number | null;
}

type BalanceLog = Pick<ReviewLogEntry, 'review' | 'rating' | 'state' | 'durationMs'>;
type BalanceCard = Pick<Card, 'id' | 'fsrs' | 'suspended'>;

export function recallVerdict(rate: number, target = REQUEST_RETENTION): RecallVerdict {
  if (rate < target - RECALL_TOLERANCE) return 'low';
  if (rate > target + RECALL_TOLERANCE) return 'high';
  return 'ok';
}

export function learningBalance(
  logs: readonly BalanceLog[],
  cards: readonly BalanceCard[],
  now: Date,
  cpm: number,
  slipping: ReadonlyMap<string, number> = new Map(),
): LearningBalance {
  const since = learningDayStart(addDays(now, -(BALANCE_DAYS - 1)));
  const recent = logs.filter((l) => l.review >= since && l.review <= now && (l.rating !== Rating.Manual || !!l.durationMs));

  const reviews = recent.filter((l) => l.state === State.Review && l.rating !== Rating.Manual);
  const recalled = reviews.filter((l) => l.rating !== Rating.Again).length;
  const recall =
    reviews.length >= MIN_RECALL_SAMPLES
      ? {
          rate: recalled / reviews.length,
          n: reviews.length,
          target: REQUEST_RETENTION,
          verdict: recallVerdict(recalled / reviews.length),
        }
      : null;

  const byDay = new Map<string, Array<number | undefined>>();
  for (const l of recent) {
    const k = learningDayKey(l.review);
    const list = byDay.get(k) ?? [];
    list.push(l.durationMs);
    byDay.set(k, list);
  }
  const first = recent.reduce<Date | undefined>((m, l) => (!m || l.review < m ? l.review : m), undefined);
  const span = first ? Math.min(BALANCE_DAYS, learningDaysBetween(first, now) + 1) : 0;
  const daysPerWeek = span >= 7 ? (byDay.size * 7) / span : null;
  const minutesPerDay =
    byDay.size > 0 ? [...byDay.values()].reduce((t, d) => t + activeTime(d, cpm), 0) / byDay.size / 60_000 : null;

  const learned = cards.filter((c) => !c.suspended && !isNew(c.fsrs));
  const leechShare = learned.length > 0 ? learned.filter((c) => slipping.has(c.id)).length / learned.length : null;

  return { recall, daysPerWeek, minutesPerDay, leechShare };
}
