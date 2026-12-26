import type { Tone } from '../core/tones';
import { learningDayKey } from '../core/time';

/** What of today was on screen last. In memory only: after a restart nothing seems to have just happened. */
let last: { day: string; share?: number; tones?: Tone[] } = { day: '' };

function today(now: Date) {
  const day = learningDayKey(now);
  if (last.day !== day) last = { day };
  return last;
}

/** How full the day was when it was last seen, so that the end of a round shows what came on top. */
export const shownShare = (now = new Date()) => today(now).share;
export const shownTones = (now = new Date()) => today(now).tones;

export function noteShare(share: number, now = new Date()): void {
  today(now).share = share;
}
export function noteTones(tones: Tone[], now = new Date()): void {
  today(now).tones = tones;
}
