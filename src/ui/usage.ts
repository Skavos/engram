import { learningDayKey } from '../core/time';
import type { Route } from './router';

/**
 * What of Recall is used, how often, and what went wrong: for „Auswertung“ only. It stays in this
 * browser, is sent nowhere and holds no text of any card.
 */
export const FEATURES = {
  extra: 'Extra-Runde',
  all: 'Alle durchgehen',
  topic: 'Ein Thema durchgehen',
  fresh: 'Geprüfte Karten lernen',
  undo: 'Antwort zurücknehmen',
  edit: 'Karte in der Runde bearbeiten',
  suspend: 'Karte aussetzen',
  import: 'Aus Skript oder Folien',
  cardNew: 'Selbst schreiben',
  review: 'Prüfen',
  improve: 'Karten verbessern',
  check: 'Fehlende Karten finden',
  topics: 'Themen aufräumen',
  why: 'Woran hakt es?',
  anki: 'Anki-Import',
  search: 'Karten durchsuchen',
  exam: 'Klausurdatum',
  cue: 'Wann du lernst',
  gemini: 'Gemini',
  backup: 'Sicherung',
} as const;
export type Feature = keyof typeof FEATURES;

/** Counted as well, but nothing one would choose to use. */
type Event = Feature | 'goal' | 'early';

/** Screens as they are called in Recall, by the first part of their address. */
export const PLACES: Partial<Record<string, string>> = {
  home: 'Heute',
  sprint: 'Runde',
  done: 'Abschluss',
  decks: 'Fächer',
  deck: 'Fach',
  card: 'Karte',
  create: 'Erstellen',
  import: FEATURES.import,
  anki: FEATURES.anki,
  improve: FEATURES.improve,
  check: FEATURES.check,
  topics: 'Themen',
  why: FEATURES.why,
  review: FEATURES.review,
  settings: 'Einstellungen',
  stats: 'Auswertung',
};

export interface Slip {
  /** Learning day. */
  day: string;
  /** The screen it happened on. */
  at: string;
  text: string;
  n: number;
}

export interface Usage {
  since: string;
  counts: Partial<Record<Event, number>>;
  last: Partial<Record<Event, string>>;
  slips: Slip[];
  /** How long the start page took, the last times (ms). */
  starts: number[];
}

const KEY = 'engram.usage';
const MAX_SLIPS = 20;
const MAX_STARTS = 20;

export function readUsage(now = new Date()): Usage {
  const none: Usage = { since: learningDayKey(now), counts: {}, last: {}, slips: [], starts: [] };
  try {
    return { ...none, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Usage> | null) };
  } catch {
    return none;
  }
}

function change(patch: (u: Usage) => void, now: Date): void {
  try {
    const u = readUsage(now);
    patch(u);
    localStorage.setItem(KEY, JSON.stringify(u));
  } catch {
    /* counting must never get in the way */
  }
}

export function noteUse(what: Event, now = new Date()): void {
  change((u) => {
    u.counts[what] = (u.counts[what] ?? 0) + 1;
    u.last[what] = learningDayKey(now);
  }, now);
}

/** Screens that are a feature of their own. */
export function noteScreen(route: Route): void {
  if (route.name in FEATURES) noteUse(route.name as Feature);
}

export function noteStart(ms: number, now = new Date()): void {
  change((u) => (u.starts = [...u.starts, Math.round(ms)].slice(-MAX_STARTS)), now);
}

/** An error message without anything it quotes: that could be the text of a card. */
export function plainError(e: unknown): string {
  const text = e instanceof Error ? `${e.name}: ${e.message}` : typeof e === 'string' ? e : 'Unbekannter Fehler';
  return text
    .replace(/["„“”'`‘’«»][^]*["„“”'`‘’«»]/g, 'Text')
    .replace(/(position \d+)[^]*/i, '$1')
    .replace(/[?#]\S*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

/** Browsers report these although nothing is wrong. */
const HARMLESS = /ResizeObserver|AbortError|transition was skipped/i;

export function noteSlip(e: unknown, now = new Date()): void {
  const text = plainError(e);
  if (HARMLESS.test(text)) return;
  const at = (typeof location === 'undefined' ? '' : location.hash).split('/')[1] || 'home';
  const day = learningDayKey(now);
  change((u) => {
    const same = u.slips.find((s) => s.day === day && s.at === at && s.text === text);
    if (same) same.n++;
    else u.slips = [...u.slips, { day, at, text, n: 1 }].slice(-MAX_SLIPS);
  }, now);
}

/** Something failed that the app can live with: for the console and for „Auswertung“. */
export function logError(e: unknown): void {
  console.error(e);
  noteSlip(e);
}

export function setUpUsage(): void {
  window.addEventListener('error', (e) => noteSlip(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => noteSlip(e.reason));
}
