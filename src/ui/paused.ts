import type { Route } from './router';

/**
 * The round that waits while one of its cards is being edited. It lives only as long as the editor
 * is open on top of it: any other screen ends it (App.tsx), so no later round picks it up by surprise.
 */
interface Paused<T> {
  route: Extract<Route, { name: 'sprint' }>;
  round: T;
  /** The card on screen: whether its answer was open, and the time spent on it so far. */
  card: { id: string; revealed: boolean; ms: number };
}

let paused: Paused<unknown> | null = null;

export function pauseRound<T>(p: Paused<T>): void {
  paused = p;
}

export function pausedRound<T>(route: Paused<T>['route']): Paused<T> | null {
  const r = paused?.route;
  const same = r && r.deckId === route.deckId && r.kind === route.kind && r.topic === route.topic;
  return same ? (paused as Paused<T>) : null;
}

export const isRoundPaused = () => paused !== null;

/** Called for every screen shown. */
export function keepPausedOn(route: Route): void {
  if (route.name !== 'sprint' && route.name !== 'cardEdit') paused = null;
}
