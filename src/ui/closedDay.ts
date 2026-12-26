import { learningDayKey } from '../core/time';

const KEY = 'engram.closed';

/** The box is closed once a learning day: seen again after every extra round it would only be a wait. */
export function closedToday(now = new Date()): boolean {
  try {
    return localStorage.getItem(KEY) === learningDayKey(now);
  } catch {
    return true;
  }
}

export function noteClosed(now = new Date()): void {
  try {
    localStorage.setItem(KEY, learningDayKey(now));
  } catch {
    /* then it closes again, no harm */
  }
}
