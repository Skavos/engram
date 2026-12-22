import { createElement, lazy, useState, type ComponentType } from 'react';

/**
 * Screens other than the start page load after it, but all of them, right away and into memory:
 * no waiting on a tap, and no screen can go missing later (offline, new version on the server).
 */
const loaders: Array<() => Promise<unknown>> = [];

export function screen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | undefined;
  const get = () => load().then((c) => (ready = c));
  const Lazy = lazy(() => get().then((c) => ({ default: c }))) as unknown as ComponentType<P>;
  loaders.push(get);
  return function Screen(props: P) {
    // Chosen once per mount: switching later would remount the screen and lose its state.
    const [View] = useState(() => ready ?? Lazy);
    return createElement(View, props);
  };
}

export async function preloadScreens(): Promise<void> {
  for (const load of loaders) await load().catch(() => undefined);
}
