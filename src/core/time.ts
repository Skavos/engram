export const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function addMs(d: Date, ms: number): Date {
  return new Date(d.getTime() + ms);
}

/** Local calendar day as `YYYY-MM-DD`. */
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Whole local calendar days from `a` to `b` (b later → positive). */
export function calendarDaysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

/** The hour of the exam day used for predictions. */
export const EXAM_HOUR = 8;

/** `YYYY-MM-DD` → local Date at EXAM_HOUR. Returns null for invalid input. */
export function examMoment(iso: string | undefined): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), EXAM_HOUR, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * A learning day starts at 04:00, not at midnight: a session at 00:30 still
 * belongs to the evening before (goal, „heute schon gewusst“, Wochenrhythmus).
 * Exam dates stay plain calendar dates.
 */
export const DAY_START_HOUR = 4;

export function learningDayStart(d: Date): Date {
  const r = new Date(d);
  if (r.getHours() < DAY_START_HOUR) r.setDate(r.getDate() - 1);
  r.setHours(DAY_START_HOUR, 0, 0, 0);
  return r;
}

/** `YYYY-MM-DD` of the learning day `d` belongs to. */
export function learningDayKey(d: Date): string {
  return dayKey(learningDayStart(d));
}

/** Whole learning days from `a` to `b`. */
export function learningDaysBetween(a: Date, b: Date): number {
  return calendarDaysBetween(learningDayStart(a), learningDayStart(b));
}
