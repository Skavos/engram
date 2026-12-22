import type { Card } from '../core/types';
import type { CheckedCard } from '../core/checking';
import { getSettings, setSuspended, undoAnswer } from '../db/repo';
import type { Route } from './router';
import { saveChecked } from './checked';

/**
 * One step of a round that can be taken back: an answer or „Karte aussetzen“. `round` is the round as it
 * was before, `card` too, so everything the step changed goes back: schedule, history, minutes, progress.
 */
export interface Step<T> {
  round: T;
  card: Card;
  sessionId: string;
  /** Time on the card when it was answered. */
  ms: number;
  suspended?: boolean;
  checked: CheckedCard[];
  lastActiveAt?: Date;
}

export async function stepOf<T>(s: Omit<Step<T>, 'lastActiveAt'>): Promise<Step<T>> {
  return { ...s, lastActiveAt: (await getSettings()).lastActiveAt };
}

/** False if the card is gone by now. */
export async function takeBack(step: Step<unknown>, now = new Date()): Promise<boolean> {
  if (step.suspended) {
    await setSuspended(step.card.id, false);
    return true;
  }
  if (!(await undoAnswer(step.card, step.sessionId, step.lastActiveAt))) return false;
  saveChecked(step.checked, now);
  return true;
}

type SprintRoute = Extract<Route, { name: 'sprint' }>;

/** The step that ended a round, for the end screen. Gone with the next round. */
let ending: { route: SprintRoute; step: Step<unknown> } | null = null;

export function setEnding(e: { route: SprintRoute; step: Step<unknown> } | null): void {
  ending = e;
}
export const getEnding = () => ending;
