import { State } from 'ts-fsrs';
import { addDays, DAY_MS } from '../time';
import { newFsrsCard } from '../scheduler';
import type { FsrsCard, SchedCard, Weight } from '../types';

export const T0 = new Date(2027, 0, 4, 8, 0, 0); // Monday, 08:00 local

export function newCard(id: string, opts: { weight?: Weight; topic?: string; createdAt?: Date } = {}): SchedCard {
  const createdAt = opts.createdAt ?? T0;
  return { id, weight: opts.weight ?? 1, topic: opts.topic, fsrs: newFsrsCard(createdAt), suspended: false, createdAt };
}

/** A learned card in Review state with given stability, last reviewed `ago` days before `now`. */
export function reviewCard(
  id: string,
  opts: { stability: number; ago: number; now?: Date; weight?: Weight; topic?: string },
): SchedCard {
  const now = opts.now ?? T0;
  const last = addDays(now, -opts.ago);
  const fsrs: FsrsCard = {
    due: new Date(last.getTime() + Math.max(1, Math.round(opts.stability)) * DAY_MS),
    stability: opts.stability,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: Math.max(1, Math.round(opts.stability)),
    learning_steps: 0,
    reps: 4,
    lapses: 0,
    state: State.Review,
    last_review: last,
  };
  return { id, weight: opts.weight ?? 1, topic: opts.topic, fsrs, suspended: false, createdAt: addDays(now, -60) };
}
