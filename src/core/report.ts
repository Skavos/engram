import { cardsDone, cardTime } from './goal';
import { breaksOf, byLearningDay } from './metrics';
import { Rating, State } from './scheduler';
import type { ReviewLogEntry } from './types';
import type { Answer, Verdict, Why } from './why';

/**
 * The numbers behind „Auswertung“ as plain text, to be pasted into a chat: whoever looks for the cause of
 * a problem sees what really happened. Names of decks, but no text of any card.
 */
export interface Group {
  label: string;
  n: number;
  known: number;
  expected: number;
}

const HOURS: Array<[string, number, number]> = [['bis 11 Uhr', 4, 11], ['11 bis 17 Uhr', 11, 17], ['ab 17 Uhr', 17, 28]];
const GAPS: Array<[string, number, number]> = [['nach 1 Tag', 0, 1.5], ['nach 2 bis 3 Tagen', 1.5, 3.5], ['nach 4 bis 7 Tagen', 3.5, 7.5], ['nach 8 bis 21 Tagen', 7.5, 21.5], ['nach mehr als 21 Tagen', 21.5, Infinity]];
const EXPECTED: Array<[string, number, number]> = [['unter 70 %', 0, 0.7], ['70 bis 80 %', 0.7, 0.8], ['80 bis 90 %', 0.8, 0.9], ['90 bis 95 %', 0.9, 0.95], ['über 95 %', 0.95, 1.01]];

/** Where it is forgotten more than expected: by the hour, by the days in between, by the expectation itself. */
export function grouped(answers: readonly Answer[], bins: Array<[string, number, number]>, of: (a: Answer) => number): Group[] {
  return bins.flatMap(([label, from, to]) => {
    const own = answers.filter((a) => of(a) >= from && of(a) < to);
    if (own.length === 0) return [];
    return [{ label, n: own.length, known: own.filter((a) => a.known).length / own.length, expected: own.reduce((s, a) => s + a.expected, 0) / own.length }];
  });
}
/** A learning day ends at 4:00, so one o'clock is late, not early. */
const hour = (d: Date) => (d.getHours() < 4 ? d.getHours() + 24 : d.getHours());

export const byHour = (a: readonly Answer[]) => grouped(a, HOURS, (x) => hour(x.at));
export const byGap = (a: readonly Answer[]) => grouped(a, GAPS, (x) => x.gap);
export const byExpected = (a: readonly Answer[]) => grouped(a, EXPECTED, (x) => x.expected);

export interface ReportDeck {
  name: string;
  active: number;
  fresh: number;
  suspended: number;
  examDays: number | null;
  slipping: number;
  why: Why;
}

export interface ReportInput {
  /** Version, device, settings: ready to read, one per line. */
  about: string[];
  decks: ReportDeck[];
  /** The last four weeks. */
  logs: readonly ReviewLogEntry[];
  answers: readonly Answer[];
  cpm: number;
  used: string[];
  slips: string[];
}

const pct = (v: number) => `${Math.round(v * 100)} %`;
const sec = (ms: number) => `${Math.round(ms / 1000)} s`;
const groupLine = (g: Group) => `${g.label}: ${pct(g.known)} gewusst, ${pct(g.expected)} erwartet, ${g.n} Antworten`;

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 'n'}`;

const VERDICT: Record<Verdict, string> = {
  few: 'noch zu früh',
  fine: 'wie erwartet',
  better: 'besser als erwartet',
  day: 'eher der letzte Tag',
  cards: 'eher einzelne Karten',
  topic: 'eher ein Thema',
  deck: 'eher das ganze Fach',
  time: 'eher die Lernmenge',
};

function dayLine(day: string, logs: readonly ReviewLogEntry[], cpm: number): string {
  const ms = logs.reduce((t, l) => t + cardTime(l.durationMs, cpm), 0);
  const missed = logs.filter((l) => l.rating === Rating.Again).length;
  const fresh = logs.filter((l) => l.state === State.New).length;
  const { n } = breaksOf(logs);
  const from = logs[0]!.review;
  return [
    `${day} ab ${String(from.getHours()).padStart(2, '0')} Uhr: ${cardsDone(logs)} Karten`,
    `${logs.length} Antworten`,
    `${missed} noch nicht`,
    `${fresh} neu`,
    `${Math.round(ms / 60_000)} Min.`,
    count(new Set(logs.map((l) => l.sessionId)).size, 'Runde'),
    ...(n ? [count(n, 'Pause')] : []),
  ].join(', ');
}

function paceLine(logs: readonly ReviewLogEntry[]): string {
  const t = logs.flatMap((l) => (l.durationMs ? [l.durationMs] : [])).sort((a, b) => a - b);
  if (t.length === 0) return 'keine Zeiten';
  const at = (p: number) => t[Math.floor(p * (t.length - 1))]!;
  const breaks = breaksOf(logs);
  return `Je Antwort: Mitte ${sec(at(0.5))}, 10 % unter ${sec(at(0.1))}, 10 % über ${sec(at(0.9))}. Über 90 s: ${breaks.n}, zusammen ${Math.round(breaks.ms / 60_000)} Min.`;
}

function deckLine(d: ReportDeck): string {
  const w = d.why;
  return [
    `${d.name}: ${d.active} Karten, ${d.fresh} davon neu, ${d.suspended} ausgesetzt`,
    d.examDays === null ? 'keine Klausur' : `Klausur in ${d.examDays} Tagen`,
    w.n ? `${pct(w.known)} gewusst, ${pct(w.expected)} erwartet, ${w.n} Antworten` : 'noch nichts wiederholt',
    `${d.slipping} immer wieder vergessen`,
    `im Schnitt ${w.late.days.toFixed(1).replace('.', ',')} Tage zu spät`,
    `Urteil: ${VERDICT[w.verdict]}`,
  ].join('; ');
}

export function reportText(r: ReportInput): string {
  const part = (title: string, lines: string[]) => [title, ...(lines.length ? lines : ['nichts']), ''];
  return [
    ...part('Recall, Auswertung der letzten 4 Wochen', r.about),
    ...part('Fächer', r.decks.map(deckLine)),
    ...part('Tage', [...byLearningDay(r.logs)].map(([day, logs]) => dayLine(day, logs, r.cpm))),
    ...part('Zeit', [paceLine(r.logs)]),
    ...part('Gewusst nach Uhrzeit', byHour(r.answers).map(groupLine)),
    ...part('Gewusst nach Abstand', byGap(r.answers).map(groupLine)),
    ...part('Gewusst nach Erwartung', byExpected(r.answers).map(groupLine)),
    ...part('Benutzt', r.used),
    ...part('Fehler', r.slips),
  ].join('\n').trimEnd();
}
