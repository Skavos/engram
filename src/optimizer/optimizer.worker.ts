/// <reference lib="webworker" />
/**
 * Runs the official FSRS optimiser (fsrs-rs, WASI build from the ts-fsrs authors) off the
 * main thread. The single-threaded wasip1 build needs no cross-origin isolation, so it works
 * on GitHub Pages. Loaded only when an optimisation is actually due.
 */
import type { OptimizeRequest, OptimizeResult } from './protocol';

self.onmessage = async (e: MessageEvent<OptimizeRequest>) => {
  const { csv, current, timezone, nextDayStartsAt } = e.data;
  try {
    const b = await import('@open-spaced-repetition/binding-wasm32-wasip1');
    const items = b.convertCsvToFsrsItems(new TextEncoder().encode(csv), nextDayStartsAt, timezone, 'FSRS-6');
    if (items.length === 0) return post({ status: 'too-few', items: 0 });
    const fitted = await b.computeParameters(items, {
      modelVersion: 'FSRS-6',
      enableShortTerm: true,
      numRelearningSteps: 1,
    });
    const before = new b.FSRSBinding(current).evaluate(items);
    const after = new b.FSRSBinding(fitted).evaluate(items);
    post({ status: 'done', items: items.length, fitted, logLossBefore: before.logLoss, logLossAfter: after.logLoss });
  } catch (err) {
    post({ status: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};

function post(r: OptimizeResult) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(r);
}
