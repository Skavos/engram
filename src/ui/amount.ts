import { followAdvice } from '../core/advice';
import { learningDayKey, learningDayStart, learningDaysBetween } from '../core/time';
import type { Settings } from '../core/types';
import { getSettings, updateSettings } from '../db/repo';
import { db } from '../db/db';

/**
 * „So viel wie nötig“: Recall sets the minutes a day itself, unless the slider was moved. They are worked
 * out in the background and hold from the next day on, so the plan never changes while one is learning.
 */
const KEY = 'engram.minutes';

interface Coming {
  /** Learning day on which they were worked out. */
  day: string;
  at: string;
  minutes: number;
}

export const setsItself = (s: Settings): boolean => s.autoMinutes !== false;

function read(now: Date): Coming | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Coming | null;
    // After a longer break they are worked out again first.
    return c && learningDaysBetween(new Date(c.at), now) <= 2 ? c : null;
  } catch {
    return null;
  }
}

/** The minutes of the next learning day. */
export function comingMinutes(s: Settings, now = new Date()): number {
  return (setsItself(s) && read(now)?.minutes) || s.dailyMinutes;
}

export const workedOutToday = (now = new Date()): boolean => read(now)?.day === learningDayKey(now);

/** `advised`: null without an exam ahead or while the minutes of now are not learned yet. */
export function noteMinutes(s: Settings, advised: number | null, now = new Date()): void {
  try {
    const next: Coming = { day: learningDayKey(now), at: now.toISOString(), minutes: followAdvice(s.dailyMinutes, advised) };
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* then today's minutes stay */
  }
}

/** Takes the new minutes over before the first answer of the day, never after it. */
export async function settleMinutes(now = new Date()): Promise<void> {
  // Worked out today: they are for tomorrow.
  if (workedOutToday(now)) return;
  const s = await getSettings();
  const next = comingMinutes(s, now);
  if (next === s.dailyMinutes) return;
  if ((await db.reviewLogs.where('review').aboveOrEqual(learningDayStart(now)).count()) > 0) return;
  await updateSettings({ dailyMinutes: next });
}
