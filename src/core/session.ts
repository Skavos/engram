import { isNew, isShortTerm, retrievability, Rating, type Grade } from './scheduler';
import { createRng } from './rng';
import { spaceSiblings } from './siblings';
import type { SchedCard } from './types';

/* ---------- §3.6 Session layout ---------- */

export const WARMUP_MIN_R = 0.8;
export const NEW_TOPIC_BLOCK = 3;

/**
 * Split new cards (in priority order) into topic blocks – the first ≤3 cards of each
 * topic, shown back to back – and the remaining cards, which get mixed in later.
 * Cards without a topic are not blocked.
 */
export function topicBlocks<C extends Pick<SchedCard, 'topic'>>(news: readonly C[]): { blocks: C[][]; rest: C[] } {
  const blockByTopic = new Map<string, C[]>();
  const blocks: C[][] = [];
  const rest: C[] = [];
  for (const c of news) {
    const topic = c.topic?.trim();
    if (!topic) {
      rest.push(c);
      continue;
    }
    let block = blockByTopic.get(topic);
    if (!block) {
      block = [];
      blockByTopic.set(topic, block);
      blocks.push(block);
    }
    if (block.length < NEW_TOPIC_BLOCK) block.push(c);
    else rest.push(c);
  }
  return { blocks, rest };
}

/** Reorder so that no two neighbours share a topic where avoidable (stable round-robin). */
export function spreadTopics<C extends Pick<SchedCard, 'topic'>>(cards: readonly C[]): C[] {
  const queues = new Map<string, C[]>();
  for (const c of cards) {
    const key = c.topic?.trim() || `\u0000${queues.size}`;
    const q = queues.get(key) ?? [];
    q.push(c);
    queues.set(key, q);
  }
  const out: C[] = [];
  const lists = [...queues.values()];
  while (out.length < cards.length) {
    for (const q of lists) {
      const c = q.shift();
      if (c) out.push(c);
    }
  }
  return out;
}

/** Cards change places only within groups of this size, so what matters most still comes first. */
export const MIX_GROUP = 10;

/** A place that changes with every review of the card, but not between looking at the plan and starting it. */
function place(c: Pick<SchedCard, 'id' | 'fsrs'>): number {
  let h = 2166136261;
  for (const ch of `${c.fsrs.reps}:${c.id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return createRng(h)();
}

/**
 * Cards learned together are due together and would come back in the same order every time. Then the
 * card before gives the next one away, and what is recalled is the sequence, not the answer.
 */
export function mixNearby<C extends Pick<SchedCard, 'id' | 'fsrs'>>(cards: readonly C[]): C[] {
  const out: C[] = [];
  for (let i = 0; i < cards.length; i += MIX_GROUP) {
    const group = cards.slice(i, i + MIX_GROUP).map((c) => ({ c, at: place(c) }));
    out.push(...group.sort((a, b) => a.at - b.at).map((x) => x.c));
  }
  return out;
}

/** Spread `units` evenly between `base` items. */
function interleave<T>(base: readonly T[], units: readonly T[][]): T[] {
  if (units.length === 0) return base.slice();
  const out: T[] = [];
  const step = base.length / units.length;
  let b = 0;
  units.forEach((unit, k) => {
    const until = Math.min(base.length, Math.round(step * (k + 0.5)));
    while (b < until) out.push(base[b++]!);
    out.push(...unit);
  });
  while (b < base.length) out.push(base[b++]!);
  return out;
}

export interface LayoutOptions {
  /** Pull 1–2 safe cards to the front. Off for re-entry (has its own warm-up) and extra rounds. */
  warmup: boolean;
  /** Keep the reviews exactly as given: the gentle start after a pause (§3.5). */
  keepOrder?: boolean;
}

/**
 * §3.6: 1–2 safe warm-up cards → core block. New concepts: first 3 cards of a topic
 * back to back, later cards mixed into the deck's reviews. Siblings are kept apart. Input is already priority-ordered.
 */
export function layoutSession<C extends SchedCard>(ordered: readonly C[], now: Date, opts: LayoutOptions): C[] {
  let rest = ordered.slice();
  const warm: C[] = [];
  if (opts.warmup && rest.length >= 3) {
    const want = rest.length >= 8 ? 2 : 1;
    const safe = rest
      .filter((c) => !isNew(c.fsrs) && !isShortTerm(c.fsrs))
      .map((c) => ({ c, r: retrievability(c.fsrs, now) }))
      .filter((x) => x.r >= WARMUP_MIN_R)
      .sort((a, b) => b.r - a.r)
      .slice(0, want)
      .map((x) => x.c);
    const ids = new Set(safe.map((c) => c.id));
    warm.push(...safe);
    rest = rest.filter((c) => !ids.has(c.id));
  }
  const known = rest.filter((c) => !isNew(c.fsrs));
  const reviews = opts.keepOrder ? known : mixNearby(known);
  const news = rest.filter((c) => isNew(c.fsrs));
  const { blocks, rest: looseNew } = topicBlocks(news);
  const units = [...blocks, ...spreadTopics(looseNew).map((c) => [c])];
  return spaceSiblings([...warm, ...interleave(reviews, units)]);
}

/* ---------- §3.6 Session flow: never end on a mistake ---------- */

export const MAX_END_REPEATS = 3;
/**
 * In-session relearning (§10): a card answered „Noch nicht“ comes back after this many other
 * cards (≈ 1 min) – the first short-term retrieval decides most of what sticks – until it was
 * recalled once. No card appears more than MAX_SEEN times per session.
 */
export const RELEARN_GAP = 5;
export const MAX_SEEN = 4;

/** goal: block of the daily goal · extra: 10 more cards · fresh: cards accepted in „Prüfen“ today · all: the whole deck. */
export type SessionKind = 'goal' | 'extra' | 'fresh' | 'all';

export interface SessionAnswer {
  cardId: string;
  grade: Grade;
}

export interface SessionState {
  readonly id: string;
  readonly deckId: string;
  readonly kind: SessionKind;
  readonly queue: readonly string[];
  readonly position: number;
  readonly answers: readonly SessionAnswer[];
  /** Cards answered with Again in this session, in order of first failure. */
  readonly failed: readonly string[];
  readonly repeatsAdded: number;
}

export function createSession(id: string, deckId: string, kind: SessionKind, queue: readonly string[]): SessionState {
  return { id, deckId, kind, queue: queue.slice(), position: 0, answers: [], failed: [], repeatsAdded: 0 };
}

export function currentCardId(s: SessionState): string | null {
  return s.queue[s.position] ?? null;
}

export function isFinished(s: SessionState): boolean {
  return s.position >= s.queue.length;
}

function seenCount(answers: readonly SessionAnswer[], cardId: string): number {
  return answers.reduce((n, a) => n + (a.cardId === cardId ? 1 : 0), 0);
}

function lastGrade(answers: readonly SessionAnswer[], cardId: string): Grade | undefined {
  for (let i = answers.length - 1; i >= 0; i--) if (answers[i]!.cardId === cardId) return answers[i]!.grade;
  return undefined;
}

/**
 * When the queue has run out and the session had a mistake, one of the failed cards
 * comes back as the last card – unless the last answer already was such a repeat that
 * went well. Capped by MAX_END_REPEATS.
 */
function withFinalRepeat(s: SessionState): SessionState {
  if (s.position < s.queue.length || s.failed.length === 0 || s.repeatsAdded >= MAX_END_REPEATS) return s;
  const last = s.answers.at(-1);
  if (!last) return s;
  if (last.grade !== Rating.Again && s.failed.includes(last.cardId)) return s;
  const fresh = (id: string) => seenCount(s.answers, id) < MAX_SEEN;
  const others = s.failed.filter((id) => id !== last.cardId && fresh(id));
  const unrecovered = others.filter((id) => lastGrade(s.answers, id) === Rating.Again);
  const pick = unrecovered[0] ?? others[0] ?? (fresh(last.cardId) ? last.cardId : undefined);
  if (!pick) return s;
  return { ...s, queue: [...s.queue, pick], repeatsAdded: s.repeatsAdded + 1 };
}

/**
 * How much of the round is behind, 0–1. Nothing is estimated or dressed up: cards shown out of all that
 * are to come, a missed card's return included – it adds one step, so the line still never stands still
 * or goes back. `earlier`: cards of this round from before a break.
 */
export function roundProgress(s: SessionState, earlier = 0): number {
  return (earlier + s.position) / Math.max(1, earlier + s.queue.length);
}

/** Skip the current card without rating it (e.g. it was just suspended). */
export function skipCurrent(s: SessionState): SessionState {
  const id = currentCardId(s);
  if (!id) return s;
  return withFinalRepeat({
    ...s,
    position: s.position + 1,
    // a suspended card cannot come back as the final repeat
    failed: s.failed.filter((f) => f !== id),
    queue: s.queue.filter((q, i) => i <= s.position || q !== id),
  });
}

/** Carry on after a break; cards that are gone by now (deleted, suspended, moved) are left out. */
export function resumeSession(s: SessionState, available: (cardId: string) => boolean): SessionState {
  return withFinalRepeat({
    ...s,
    failed: s.failed.filter(available),
    queue: s.queue.filter((id, i) => i < s.position || available(id)),
  });
}

/** Record an answer for the current card. */
export function recordAnswer(s: SessionState, cardId: string, grade: Grade): SessionState {
  const answers = [...s.answers, { cardId, grade }];
  const failed = grade === Rating.Again && !s.failed.includes(cardId) ? [...s.failed, cardId] : s.failed;
  const position = s.position + 1;
  let queue = s.queue;
  // Relearn within the session – unless it is coming back anyway.
  if (grade === Rating.Again && seenCount(answers, cardId) < MAX_SEEN && !s.queue.slice(position).includes(cardId)) {
    const at = Math.min(s.queue.length, position + RELEARN_GAP);
    queue = [...s.queue.slice(0, at), cardId, ...s.queue.slice(at)];
  }
  return withFinalRepeat({ ...s, answers, failed, queue, position });
}

/**
 * The next minutes of a longer round, planned afresh: what comes next follows from the answers so far.
 * Missed cards that are still open keep their distance, so they come back as if nothing had happened.
 */
export function carryOn(s: SessionState, planned: readonly string[]): SessionState {
  const open = s.queue.slice(s.position).flatMap((id, i) => (lastGrade(s.answers, id) === Rating.Again ? [{ id, i }] : []));
  const queue = planned.filter((id) => !open.some((o) => o.id === id));
  for (const { id, i } of open) queue.splice(Math.min(i, queue.length), 0, id);
  return { ...s, queue: [...s.queue.slice(0, s.position), ...queue] };
}

/**
 * Time is up (a block of real minutes): no further cards, but the missed ones still come back until
 * each was known once (MAX_SEEN at most). A card left at „Noch nicht“ would not be learned today.
 */
export function wrapUp(s: SessionState): SessionState {
  if (s.position >= s.queue.length) return s;
  const open = s.queue
    .slice(s.position)
    .filter((id) => lastGrade(s.answers, id) === Rating.Again && seenCount(s.answers, id) < MAX_SEEN);
  return withFinalRepeat({ ...s, queue: [...s.queue.slice(0, s.position), ...new Set(open)] });
}
