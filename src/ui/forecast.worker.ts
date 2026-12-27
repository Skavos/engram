/// <reference lib="webworker" />
import { neededMinutes } from '../core/advice';
import { forecastExamRecall, type ForecastInput } from '../core/forecast';
import { configureScheduler } from '../core/scheduler';

export type ForecastJob =
  | { inputs: ForecastInput[]; weights?: number[] }
  /** Per deck with an exam: its cards, and what each number of minutes a day would mean for it. */
  | { advise: { decks: Array<{ cards: number; byMinutes: Record<number, ForecastInput> }>; minutes: number }; weights?: number[] };

/** Exam forecast for the dashboard and settings, off the main thread (the simulation can take a second). */
self.onmessage = (e: MessageEvent<ForecastJob>) => {
  try {
    configureScheduler(e.data.weights);
    if ('inputs' in e.data) return self.postMessage(e.data.inputs.map(forecastExamRecall));
    const { decks, minutes } = e.data.advise;
    const all = decks.reduce((n, d) => n + d.cards, 0);
    const known = new Map<number, number>();
    const recall = (m: number) => {
      if (!known.has(m)) known.set(m, decks.reduce((sum, d) => sum + (forecastExamRecall(d.byMinutes[m]!).withPlan * d.cards) / all, 0));
      return known.get(m)!;
    };
    const needed = neededMinutes(recall);
    self.postMessage({ minutes: needed, recall: recall(needed), now: recall(minutes) });
  } catch {
    self.postMessage(null);
  }
};
