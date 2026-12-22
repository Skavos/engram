import type { CheckedCard } from '../core/checking';
import { learningDayKey } from '../core/time';

/** What was accepted in „Prüfen“ today. Like a round (round.ts) it lasts for the learning day and survives a restart. */
const KEY = 'engram.checked';

export function checkedToday(now: Date): CheckedCard[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { day: string; cards: CheckedCard[] } | null;
    return saved?.day === learningDayKey(now) ? saved.cards : [];
  } catch {
    return [];
  }
}

export function saveChecked(cards: CheckedCard[], now: Date): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: learningDayKey(now), cards }));
  } catch {
    /* private mode: the cards simply come with the usual rounds */
  }
}

export function removeChecked(id: string, now: Date): void {
  saveChecked(checkedToday(now).filter((x) => x.id !== id), now);
}

export function addChecked(card: CheckedCard, now: Date): void {
  saveChecked([...checkedToday(now).filter((x) => x.id !== card.id), card], now);
}
