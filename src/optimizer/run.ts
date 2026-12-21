import { default_w } from 'ts-fsrs';
import { configureScheduler, parseWeights } from '../core/scheduler';
import { countsAsReview, optimizeDue, shouldAdopt, toRevlogCsv } from '../core/optimize';
import { DAY_START_HOUR } from '../core/time';
import { db } from '../db/db';
import { getSettings, updateSettings } from '../db/repo';
import type { OptimizeRequest, OptimizeResult } from './protocol';

const TIMEOUT_MS = 3 * 60_000;
let running = false;

export type OptimizeOutcome =
  | { kind: 'skipped'; reason: string }
  | { kind: 'adopted'; reviews: number; logLossBefore: number; logLossAfter: number }
  | { kind: 'kept'; reviews: number; logLossBefore: number; logLossAfter: number }
  | { kind: 'failed'; message: string };

/**
 * Re-fits the FSRS parameters on the own reviews when due (≥ 1000 reviews, monthly).
 * New values replace the current ones only if they predict the own forgetting better.
 * Silent: nothing is shown while it runs; the result appears under Einstellungen → Erweitert.
 */
export async function maybeOptimize(now = new Date(), opts: { force?: boolean } = {}): Promise<OptimizeOutcome> {
  if (running) return { kind: 'skipped', reason: 'running' };
  running = true;
  try {
    const settings = await getSettings();
    // Cheap check first (every app start); the logs are read only when a fit is due.
    const decision = optimizeDue(await db.reviewLogs.count(), settings, now);
    if (!decision.due && !opts.force) return { kind: 'skipped', reason: decision.reason };
    const logs = await db.reviewLogs.toArray();
    const reviews = logs.filter(countsAsReview).length;

    await updateSettings({ fsrsOptimizeTriedAt: now });
    const current = settings.fsrsWeights ?? [...default_w];
    const result = await inWorker({
      csv: toRevlogCsv(logs),
      current,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      nextDayStartsAt: DAY_START_HOUR,
    });
    if (result.status === 'error') return { kind: 'failed', message: result.message };
    if (result.status === 'too-few') return { kind: 'skipped', reason: 'too-few' };

    const before = { logLoss: result.logLossBefore };
    const after = { logLoss: result.logLossAfter };
    const parsed = parseWeights(result.fitted.join(','));
    const adopt = parsed.ok && shouldAdopt(before, after);
    await updateSettings({
      fsrsOptimizedAt: now,
      fsrsOptimizedReviews: reviews,
      fsrsOptimizeAdopted: adopt,
      ...(adopt && parsed.ok ? { fsrsWeights: parsed.w, fsrsSource: 'auto' as const } : {}),
    });
    if (adopt && parsed.ok) configureScheduler(parsed.w);
    return { kind: adopt ? 'adopted' : 'kept', reviews, logLossBefore: result.logLossBefore, logLossAfter: result.logLossAfter };
  } catch (e) {
    return { kind: 'failed', message: e instanceof Error ? e.message : String(e) };
  } finally {
    running = false;
  }
}

function inWorker(req: OptimizeRequest): Promise<OptimizeResult> {
  return new Promise((resolve) => {
    const w = new Worker(new URL('./optimizer.worker.ts', import.meta.url), { type: 'module' });
    const done = (r: OptimizeResult) => {
      window.clearTimeout(timer);
      w.terminate();
      resolve(r);
    };
    const timer = window.setTimeout(() => done({ status: 'error', message: 'Zeitüberschreitung' }), TIMEOUT_MS);
    w.onmessage = (e: MessageEvent<OptimizeResult>) => done(e.data);
    w.onerror = (e) => done({ status: 'error', message: e.message || 'Worker-Fehler' });
    w.postMessage(req);
  });
}
