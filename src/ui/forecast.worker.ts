/// <reference lib="webworker" />
import { neededCards } from '../core/advice';
import { forecastExamRecall, type ForecastInput } from '../core/forecast';
import { configureScheduler } from '../core/scheduler';

export type ForecastJob =
  | { inputs: ForecastInput[]; weights?: number[] }
  /** Per deck with an exam: its cards, and what each limit would mean for it. */
  | { advise: { decks: Array<{ cards: number; byAmount: Record<number, ForecastInput> }>; chosen: number }; weights?: number[] };

/** Exam forecast for the dashboard and settings, off the main thread (the simulation can take a second). */
self.onmessage = (e: MessageEvent<ForecastJob>) => {
  try {
    configureScheduler(e.data.weights);
    if ('inputs' in e.data) return self.postMessage(e.data.inputs.map(forecastExamRecall));
    const { decks, chosen } = e.data.advise;
    const all = decks.reduce((n, d) => n + d.cards, 0);
    const known = new Map<number, number>();
    const recall = (n: number) => {
      if (!known.has(n)) known.set(n, decks.reduce((sum, d) => sum + (forecastExamRecall(d.byAmount[n]!).withPlan * d.cards) / all, 0));
      return known.get(n)!;
    };
    const needed = neededCards(recall);
    self.postMessage({ cards: needed, recall: recall(needed), now: recall(chosen) });
  } catch {
    self.postMessage(null);
  }
};
