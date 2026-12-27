import { WEEK_TARGET_DAYS } from '../core/stats';
import type { SessionKind } from '../core/session';
import type { Weight } from '../core/types';
import type { DayGoal, DecksToday, ExtraMix } from './plan';

/** One wording for weights everywhere (Prüfen, Editor, Kartenliste). */
export const WEIGHT_LABEL: Record<Weight, string> = {
  1: 'Normal',
  2: 'Wichtig',
  3: 'Sehr wichtig',
};

export const WEIGHT_HINT = 'Wichtigere Karten kommen früher und öfter dran, vor allem kurz vor der Klausur.';

/** „28 Min.“, from an hour and a half on „2,5 Std.“. */
export function durationText(minutes: number): string {
  return minutes < 90 ? `${minutes} Min.` : `${String(Math.round(minutes / 30) / 2).replace('.', ',')} Std.`;
}

const cardCount = (n: number) => (n === 1 ? '1 Karte' : `${n} Karten`);

const freshPart = (g: DayGoal) => (g.fresh > 0 ? `, davon ${g.fresh} neu` : '');

/** The headline of the start page: what today asks for. No number after a pause (§3.5). */
export function todayTitle(p: { hasCards: boolean; goalReached: boolean; reentry: boolean; goal: DayGoal }): string {
  if (!p.hasCards) return 'Heute';
  if (p.goalReached) return 'Heute geschafft.';
  if (p.reentry || p.goal.reached) return 'Heute';
  return `${p.goal.doneMinutes > 0 ? 'Noch' : 'Heute'} ${p.goal.leftMinutes}\u00a0Min.`;
}

/** What is recommended today, as a title. */
export function goalTitle(g: DayGoal): string {
  if (g.reached && g.doneMinutes === 0) return 'Heute ist nichts eingeplant.';
  if (g.reached) return `${g.doneMinutes} Min. gelernt${g.extraMinutes > 0 ? `, davon ${g.extraMinutes} extra` : ''}`;
  return `Heute ${g.doneMinutes > 0 ? 'noch ' : ''}${g.leftMinutes} Min.`;
}

export function goalDetail(g: DayGoal): string {
  if (!g.reached) return `Etwa ${cardCount(g.cards)}${freshPart(g)}`;
  if (g.doneMinutes === 0) return 'Was du jetzt lernst, ist extra.';
  return 'Tagesplan geschafft. Alles Weitere ist extra.';
}

/** „Heute 1 von 2 Fächern, offen: Bio“; nothing with a single deck or before the first card. */
export function decksToday(t: DecksToday): string | null {
  return t.learned > 0 && t.of > 1 ? `Heute ${t.learned} von ${t.of} Fächern${t.open ? `, offen: ${t.open}` : ''}` : null;
}

/** „6 fällig, 3 neu, 1 vorgezogen“ */
export function mixLabel(m: ExtraMix): string {
  return [m.due && `${m.due} fällig`, m.fresh && `${m.fresh} neu`, m.early && `${m.early} vorgezogen`].filter(Boolean).join(', ');
}

/** The button for a round of cards accepted in „Prüfen“. */
export function checkedLabel(r: { count: number; total: number }): string {
  if (r.total > r.count) return `${r.count} von ${r.total} geprüften Karten lernen`;
  return r.count === 1 ? 'Die geprüfte Karte lernen' : `${r.count} geprüfte Karten lernen`;
}

/** The button that starts the next batch in „Prüfen“. */
export function checkLabel(left: number, batch: number): string {
  if (left > batch) return `Nächste ${batch} prüfen`;
  return left === 1 ? '1 Karte prüfen' : `${left} Karten prüfen`;
}

/** The button for a round through the whole deck. Like every start button it says how long it takes. */
export function roundLabel(r: { count: number; minutes: number; started: boolean }): string {
  if (r.started) return `Weiter durchgehen (noch ${r.count}, ${durationText(r.minutes)})`;
  return `${r.count === 1 ? 'Die eine Karte' : `Alle ${r.count}`} durchgehen (${durationText(r.minutes)})`;
}

/** The button for the next round of a deck, the same words on the start page and in the deck. */
export function startLabel(o: { kind: SessionKind; minutes: number }): string {
  return `${o.kind === 'extra' ? 'Extra-Runde' : 'Runde'} starten (${o.minutes} Min.)`;
}

/** The headline after a round. Ended early is no failure, but it is not „geschafft“ either. */
export function doneTitle(s: { kind: SessionKind; returned: boolean; early?: boolean; day?: unknown }): string {
  if (s.returned) return 'Schön, dass du wieder da bist.';
  // Under the name of the deck.
  if (s.day && s.kind === 'goal') return 'Für heute geschafft.';
  return `${s.kind === 'extra' ? 'Extra-Runde' : 'Runde'} ${s.early ? 'beendet' : 'geschafft'}.`;
}

/** „Morgen empfohlen: 15 Min., etwa 30 Karten, davon 3 neu“ */
export function tomorrowLabel(g: DayGoal): string {
  if (g.reached) return 'Morgen steht nichts Dringendes an.';
  return `Morgen empfohlen: ${g.leftMinutes} Min., etwa ${cardCount(g.cards)}${freshPart(g)}`;
}

/** Points that learning has to add before it is worth naming both values. */
const WORTH_NAMING = 5;

/**
 * Learning is the condition for the forecast, so it says so. Where it hardly adds anything the value
 * holds either way, and a difference of a point or two would only speak against learning.
 */
export function forecastLabel({ withPlan, withoutReview }: { withPlan: number; withoutReview: number }): string {
  const [learned, left] = [Math.round(withPlan * 100), Math.round(withoutReview * 100)];
  return learned - left >= WORTH_NAMING
    ? `Am Klausurtag abrufbar: mit Lernen etwa ${learned}\u00a0%, ohne\u00a0${left}\u00a0%`
    : `Am Klausurtag etwa ${learned}\u00a0% abrufbar`;
}

export function weekLabel(count: number): string {
  return count > WEEK_TARGET_DAYS ? `${count} Tage` : `${count} von ${WEEK_TARGET_DAYS} Tagen`;
}

/** „Mit 30 Min. am Tag wüsstest du in der Klausur etwa 6 von 100 Karten mehr.“ */
export function moreCardsLabel(minutes: number, more: number): string {
  return `Mit ${minutes}\u00a0Min. am Tag wüsstest du in der Klausur etwa ${more} von 100 Karten mehr.`;
}

/** The recommendation next to the chosen minutes: a gain of a point is within the estimate. */
export function timeLabel(chosen: number, a: { minutes: number; enough: boolean; recall: number; now: number }): string | null {
  const more = Math.round(a.recall * 100) - Math.round(a.now * 100);
  if (a.minutes > chosen && more > 1) return moreCardsLabel(a.minutes, more);
  return a.enough || a.minutes > chosen ? `${chosen}\u00a0Min. am Tag reichen, mehr brächte kaum etwas.` : null;
}

/** What the recommended minutes would mean for one deck, if it is worth naming. */
export function advisedLabel(minutes: number, withPlan: number, advised?: { minutes: number; recall: number }): string | null {
  if (!advised || advised.minutes <= minutes || Math.round(advised.recall * 100) - Math.round(withPlan * 100) < WORTH_NAMING) return null;
  return `Mit ${advised.minutes} Min. pro Lerntag etwa ${Math.round(advised.recall * 100)}\u00a0%`;
}

export function toughLabel(count: number, deck: string): string {
  return count === 1 ? `1 Karte in ${deck} hakt immer wieder.` : `${count} Karten in ${deck} haken immer wieder.`;
}
