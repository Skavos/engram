import { Rating, scheduler, State } from './scheduler';
import { addDays, DAY_MS, learningDayKey, learningDayStart, learningDaysBetween } from './time';
import { topicName } from './topics';
import type { Card, ReviewLogEntry } from './types';

/**
 * „Woran hakt es?“: much was forgotten – was it the day, single cards, a topic, the whole deck or too
 * little time? FSRS says for every answer how likely it was to be known. The reasons leave different
 * traces in what is missing from that: only on one day, only on some cards, a little on every card,
 * or already in the expectation, because the cards came late. Each is fitted to the own answers, and
 * the one that explains them best is named. How often this is right: docs/UX-PRUEFUNG.md.
 */
export const WHY_DAYS = 28;
/** Below this many answers on earlier days any reason would be guessed. */
export const MIN_ANSWERS = 30;
/** Below this many answers a single day says nothing. */
export const MIN_DAY = 8;
/** How much better (log-likelihood) a reason has to explain the answers than „as expected“. */
const CLEAR = 2;
/** A card that does not stick is recalled at most this often compared with the expectation. */
const TOUGH = 0.4;
/** More than this share of the cards is no longer „single cards“ but the deck. */
const FEW_CARDS = 0.12;
/** Fewer cards than this are single cards, not a topic. */
const TOPIC_CARDS = 4;
/** A topic stands out only this clearly: there are many of them, and one is always the worst. */
const TOPIC_CLEAR = 3.5;
/** Cards coming late cost at least this much recall before it counts as the reason. */
const LATE_COST = 0.08;

type Log = Pick<ReviewLogEntry, 'cardId' | 'review' | 'rating' | 'state' | 'due' | 'stability'>;
type WhyCard = Pick<Card, 'id' | 'suspended' | 'freshSince' | 'topic'>;

export type Verdict = 'few' | 'fine' | 'better' | 'day' | 'cards' | 'topic' | 'deck' | 'time';

export interface Why {
  verdict: Verdict;
  /** Answers of the last four weeks: how many, the share known and the share FSRS expected. */
  n: number;
  known: number;
  expected: number;
  /** The last day with this deck; `usual`: how many of its cards would have been known on other days. */
  last: { day: string; n: number; known: number; usual: number; worse: boolean } | null;
  /** Cards that do not stick although the others do, on how many days each was missed, most often first. */
  tough: Array<{ id: string; missed: number }>;
  /** Their share of all misses. */
  toughShare: number;
  /** The topic that is missed clearly more often than the rest of the deck. */
  topic?: string;
  /** Cards came this many days later than planned, on average, and it cost this much recall. */
  late: { days: number; cost: number };
}

export interface Answer {
  cardId: string;
  day: string;
  at: Date;
  /** Days since the review before. */
  gap: number;
  known: boolean;
  /** Recall FSRS expected at that moment … */
  expected: number;
  /** … and would have expected on the planned day. */
  onTime: number;
  late: number;
}

/** The first answer to each card on each learning day; later ones that day only show the short-term memory. */
export function judgedAnswers(logs: readonly Log[], cards: readonly WhyCard[], now: Date): Answer[] {
  const from = learningDayStart(addDays(now, -(WHY_DAYS - 1)));
  const since = new Map(cards.filter((c) => !c.suspended).map((c) => [c.id, c.freshSince && c.freshSince > from ? c.freshSince : from]));
  const seen = new Set<string>();
  const out: Answer[] = [];
  for (const l of [...logs].sort((a, b) => a.review.getTime() - b.review.getTime())) {
    const start = since.get(l.cardId);
    // ts-fsrs keeps the date of the review before in `due`; reviews from Anki come without a stability.
    const before = new Date(l.due);
    if (!start || l.review < start || l.review > now || l.rating === Rating.Manual || l.state === State.New || !(l.stability > 0)) continue;
    if (learningDaysBetween(before, l.review) < 1) continue;
    const day = learningDayKey(l.review);
    const key = `${day} ${l.cardId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const gap = (l.review.getTime() - before.getTime()) / DAY_MS;
    // The goal of 90 % is reached after `stability` days, but never planned below one day.
    const plan = Math.max(1, Math.round(l.stability));
    out.push({
      cardId: l.cardId,
      day,
      at: l.review,
      gap,
      known: l.rating !== Rating.Again,
      expected: scheduler.forgetting_curve(gap, l.stability),
      onTime: scheduler.forgetting_curve(Math.min(gap, plan), l.stability),
      late: Math.max(0, gap - plan),
    });
  }
  return out;
}

const chance = (a: Answer, factor: number) => Math.min(0.99, Math.max(0.01, a.expected * factor));
const fit = (answers: readonly Answer[], factor: number) =>
  answers.reduce((sum, a) => sum + Math.log(a.known ? chance(a, factor) : 1 - chance(a, factor)), 0);
const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The factor on the expected recall that fits these answers best, and how much better than `usual` it does. */
function bestFactor(answers: readonly Answer[], usual = 1): { factor: number; gain: number } {
  const base = fit(answers, usual);
  let best = { factor: usual, gain: 0 };
  for (let f = 0.3; f <= 1.3; f += 0.02) {
    const gain = fit(answers, f) - base;
    if (gain > best.gain) best = { factor: f, gain };
  }
  return best;
}

/** The same if only some cards are hard and all others are as expected; which ones these are. */
function toughOnes(answers: readonly Answer[]): { cards: Why['tough']; gain: number; share: number } {
  const byCard = new Map<string, Answer[]>();
  for (const a of answers) byCard.set(a.cardId, [...(byCard.get(a.cardId) ?? []), a]);
  // How much better „hard“ explains the answers to this one card than „as expected“.
  const odds = [...byCard].map(([id, own]) => ({ id, odds: Math.exp(fit(own, TOUGH) - fit(own, 1)), missed: own.filter((a) => !a.known).length }));
  let best = { share: 0, gain: 0 };
  for (let share = 0.01; share < 0.5; share += 0.01) {
    const gain = odds.reduce((sum, c) => sum + Math.log(1 - share + share * c.odds), 0);
    if (gain > best.gain) best = { share, gain };
  }
  const hard = odds.filter((c) => best.share * c.odds > 1 - best.share).sort((a, b) => b.missed - a.missed);
  return { cards: hard.map(({ id, missed }) => ({ id, missed })), gain: best.gain, share: hard.length / Math.max(1, odds.length) };
}

/** Topics compared with the deck as it is, so a deck that is hard as a whole does not blame its first topic. */
function weakTopic(answers: readonly Answer[], cards: readonly WhyCard[], usual: number): string | undefined {
  const topicOf = new Map(cards.map((c) => [c.id, c.topic ? topicName(c.topic) : '']));
  const byTopic = new Map<string, Answer[]>();
  for (const a of answers) byTopic.set(topicOf.get(a.cardId)!, [...(byTopic.get(topicOf.get(a.cardId)!) ?? []), a]);
  return [...byTopic]
    .map(([name, own]) => ({ name, cards: new Set(own.map((a) => a.cardId)).size, ...bestFactor(own, usual) }))
    .filter((t) => t.name && t.cards >= TOPIC_CARDS && t.factor < Math.min(1, usual) && t.gain >= TOPIC_CLEAR)
    .sort((a, b) => b.gain - a.gain)[0]?.name;
}

export function whyForgotten(logs: readonly Log[], cards: readonly WhyCard[], now: Date): Why {
  const all = judgedAnswers(logs, cards, now);
  const day = all.at(-1)?.day;
  const last = all.filter((a) => a.day === day);
  // The last day is compared with the ones before, so it must not count among them.
  const before = all.filter((a) => a.day !== day);
  const enough = before.length >= MIN_ANSWERS;

  const deck = bestFactor(before);
  const single = toughOnes(before);
  // A few cards that never stick count even where the deck as a whole is as expected.
  const few = single.gain >= CLEAR && single.share <= FEW_CARDS;
  const less = enough && (few || (deck.factor < 1 && Math.max(deck.gain, single.gain) >= CLEAR));
  const topic = enough ? weakTopic(before, cards, deck.factor) : undefined;
  const reason = topic ? 'topic' : !less ? null : deck.gain >= single.gain || single.share > FEW_CARDS ? 'deck' : 'cards';
  const tough = reason === 'cards' ? single.cards : [];
  const isTough = new Set(tough.map((c) => c.id));
  const misses = all.filter((a) => !a.known);
  const today = bestFactor(last, deck.factor);
  const worse = enough && last.length >= MIN_DAY && today.factor < deck.factor && today.gain >= CLEAR;
  const late = { days: mean(all.map((a) => a.late)), cost: mean(all.map((a) => a.onTime - a.expected)) };

  return {
    verdict: !enough
      ? 'few'
      : worse
        ? 'day'
        : (reason ?? (late.cost >= LATE_COST ? 'time' : deck.factor > 1 && deck.gain >= CLEAR ? 'better' : 'fine')),
    n: all.length,
    known: mean(all.map((a) => Number(a.known))),
    expected: mean(all.map((a) => a.expected)),
    last: day ? { day, n: last.length, known: last.filter((a) => a.known).length, usual: last.reduce((sum, a) => sum + chance(a, deck.factor), 0), worse } : null,
    tough,
    toughShare: misses.length ? misses.filter((a) => isTough.has(a.cardId)).length / misses.length : 0,
    topic,
    late,
  };
}
