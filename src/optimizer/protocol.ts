export interface OptimizeRequest {
  csv: string;
  /** Parameters in use now (own ones or the ts-fsrs defaults) – the bar to beat. */
  current: number[];
  timezone: string;
  /** Hour the learning day starts (§2: 4:00). */
  nextDayStartsAt: number;
}

export type OptimizeResult =
  | { status: 'done'; items: number; fitted: number[]; logLossBefore: number; logLossAfter: number }
  | { status: 'too-few'; items: number }
  | { status: 'error'; message: string };
