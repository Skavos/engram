/// <reference lib="webworker" />
import { forecastExamRecall, type ForecastInput } from '../core/forecast';
import { configureScheduler } from '../core/scheduler';

/** Exam forecast for the dashboard and settings, off the main thread (the simulation can take a second). */
self.onmessage = (e: MessageEvent<{ inputs: ForecastInput[]; weights?: number[] }>) => {
  try {
    configureScheduler(e.data.weights);
    self.postMessage(e.data.inputs.map(forecastExamRecall));
  } catch {
    self.postMessage(null);
  }
};
