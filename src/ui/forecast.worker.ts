/// <reference lib="webworker" />
import { adviseMinutes } from '../core/advice';
import { forecastExamRecall, type ForecastInput } from '../core/forecast';
import { configureScheduler } from '../core/scheduler';

export type ForecastJob =
  | { inputs: ForecastInput[]; weights?: number[] }
  /** Per deck with an exam: its cards, and what each number of minutes a day would mean for it. */
  | { advise: { decks: Array<{ cards: number; byMinutes: Record<number, ForecastInput> }>; usual: number | null; minutes: number }; weights?: number[] };

/** Exam forecast for the dashboard and settings, off the main thread (the simulation can take a second). */
self.onmessage = (e: MessageEvent<ForecastJob>) => {
  try {
    configureScheduler(e.data.weights);
    if ('inputs' in e.data) return self.postMessage(e.data.inputs.map(forecastExamRecall));
    const { decks, usual, minutes } = e.data.advise;
    const known = new Map<number, number[]>();
    const perDeck = (m: number) => {
      if (!known.has(m)) known.set(m, decks.map((d) => forecastExamRecall(d.byMinutes[m]!).withPlan));
      return known.get(m)!;
    };
    const all = decks.reduce((n, d) => n + d.cards, 0);
    const recall = (m: number) => perDeck(m).reduce((sum, r, i) => sum + (r * decks[i]!.cards) / all, 0);
    const advice = adviseMinutes(recall, usual);
    self.postMessage({ ...advice, perDeck: perDeck(advice.minutes), recall: recall(advice.minutes), now: recall(minutes) });
  } catch {
    self.postMessage(null);
  }
};
