/// <reference lib="webworker" />
import { forecastExamRecall, type ForecastInput } from '../core/forecast';
import { configureScheduler } from '../core/scheduler';

/** Exam forecast for the dashboard, off the main thread (the simulation can take a second). */
self.onmessage = (e: MessageEvent<{ input: ForecastInput; weights?: number[] }>) => {
  try {
    configureScheduler(e.data.weights);
    self.postMessage(forecastExamRecall(e.data.input).withPlan);
  } catch {
    self.postMessage(null);
  }
};
