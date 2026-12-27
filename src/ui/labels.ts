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

/** „1 Karte“, „12 Karten“, never broken over two lines. */
export const cardCount = (n: number) => (n === 1 ? '1\u00a0Karte' : `${n}\u00a0Karten`);


/** The headline of the start page: what today asks for. No number after a pause (§3.5). */
export function todayTitle(p: { hasCards: boolean; goalReached: boolean; reentry: boolean; goal: DayGoal }): string {
  if (!p.hasCards) return 'Heute';
  if (p.goalReached) return 'Heute geschafft.';
  if (p.reentry || p.goal.reached) return 'Heute';
  return `${p.goal.doneCards > 0 ? 'Noch' : 'Heute'} ${cardCount(p.goal.cards)}`;
}

/** What is recommended today, as a title. */
export function goalTitle(g: DayGoal): string {
  if (g.reached && g.doneCards === 0) return 'Heute ist nichts eingeplant.';
  if (g.reached) return `${cardCount(g.doneCards)} in etwa ${durationText(g.doneMinutes)}`;
  return `Heute ${g.doneCards > 0 ? 'noch ' : ''}${cardCount(g.cards)}`;
}

/** How long it takes. Nothing once the plan is done: headline and button say that already. */
export function goalDetail(g: DayGoal): string | null {
  return g.reached ? null : `Etwa ${durationText(g.minutes)}${g.fresh === 0 ? '' : g.fresh === g.cards ? ', alles neu' : g.fresh === 1 ? ', 1 neue Karte' : `, ${g.fresh} neue Karten`}`;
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

/** The button for a round through the whole deck: the one that can take much longer than usual, so it says how long. */
export function roundLabel(r: { count: number; minutes: number; started: boolean }): string {
  if (r.started) return `Weiter durchgehen (noch ${r.count}, ${durationText(r.minutes)})`;
  return `${r.count === 1 ? 'Die eine Karte' : `Alle ${r.count}`} durchgehen (${durationText(r.minutes)})`;
}

/** The button for the next round of a deck, the same words on the start page and in the deck. */
export function startLabel(o: { kind: SessionKind; count: number }): string {
  return `${o.kind === 'extra' ? 'Extra-Runde' : 'Runde'} starten (${cardCount(o.count)})`;
}

/** „Weiter mit Bio (12 Karten)“, without a name in the same deck. */
export function goOnLabel(count: number, deck?: string): string {
  return `Weiter${deck ? ` mit ${deck}` : ''} (${cardCount(count)})`;
}

/** The headline after a round. Ended early is no failure, but it is not „geschafft“ either. */
export function doneTitle(s: { kind: SessionKind; returned: boolean; early?: boolean; day?: unknown }): string {
  if (s.returned) return 'Schön, dass du wieder da bist.';
  // Under the name of the deck.
  if (s.day && s.kind === 'goal') return 'Für heute geschafft.';
  return `${s.kind === 'extra' ? 'Extra-Runde' : 'Runde'} ${s.early ? 'beendet' : 'geschafft'}.`;
}

/** „Morgen etwa 30 Karten, 3 davon neu“ */
export function tomorrowLabel(g: DayGoal): string {
  if (g.reached) return 'Morgen ist nichts dran.';
  return `Morgen etwa ${cardCount(g.cards)}${g.fresh > 0 ? `, ${g.fresh} davon neu` : ''}`;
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
    ? `In der Klausur weißt du etwa ${learned}\u00a0%, ohne\u00a0Lernen ${left}\u00a0%`
    : `In der Klausur weißt du etwa ${learned}\u00a0%`;
}

export function weekLabel(count: number): string {
  return count > WEEK_TARGET_DAYS ? `${count} Tage` : `${count} von ${WEEK_TARGET_DAYS} Tagen`;
}

/** The needed amount next to the chosen one: a gain of a point is within the estimate. */
export function amountLabel(chosen: number, a: { cards: number; recall: number; now: number }): string {
  const more = Math.round(a.recall * 100) - Math.round(a.now * 100);
  if (a.cards > chosen && more > 1) return `Mit bis zu ${cardCount(a.cards)} am Tag wüsstest du in der Klausur etwa ${more} von 100 mehr.`;
  return `Bis zu ${cardCount(chosen)} am Tag reichen, mehr brächte kaum etwas.`;
}

/** Below the slider: whether the chosen limit is enough, else which one is recommended. */
export function enoughLabel(chosen: number, a: { cards: number; recall: number }): string {
  if (a.cards <= chosen) return 'Das reicht, mehr brächte kaum etwas.';
  return `Empfohlen sind ${a.cards}, dann weißt du etwa ${Math.round(a.recall * 100)}\u00a0%.`;
}

export function toughLabel(count: number, deck: string): string {
  return count === 1 ? `1 Karte in ${deck} wird immer wieder vergessen.` : `${count} Karten in ${deck} werden immer wieder vergessen.`;
}
