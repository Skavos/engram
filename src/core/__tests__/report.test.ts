import { Rating, State } from 'ts-fsrs';
import { expect, it } from 'vitest';
import { byExpected, byGap, byHour, reportText } from '../report';
import { addDays } from '../time';
import type { ReviewLogEntry } from '../types';
import { judgedAnswers, whyForgotten } from '../why';
import { T0 } from './helpers';

const at = (day: number, h: number) => { const d = addDays(T0, day); d.setHours(h, 0, 0, 0); return d; };
/** One card asked again after `gap` days, as stable as that, so 90 % is expected. */
const log = (cardId: string, day: number, h: number, known: boolean, gap = 2, durationMs = 12_000): ReviewLogEntry =>
  ({ cardId, deckId: 'd', sessionId: `${day}`, review: at(day, h), rating: known ? Rating.Good : Rating.Again, state: State.Review, durationMs, due: at(day - gap, h), stability: gap }) as unknown as ReviewLogEntry;

const cards = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, suspended: false }));
const logs = [
  ...cards.map((c, i) => log(c.id, 10, 8, i >= 4)),
  ...cards.map((c, i) => log(c.id, 20, 21, i >= 20, 10)),
  log('c0', 21, 1, false, 1, 300_000), // one o'clock at night: still the day before
];
const now = at(22, 12);
const answers = judgedAnswers(logs, cards, now);

it('shows where it is forgotten more than expected', () => {
  expect(byHour(answers).map((g) => [g.label, g.n, Math.round(g.known * 100)])).toEqual([['bis 11 Uhr', 40, 90], ['ab 17 Uhr', 40, 50]]);
  expect(byGap(answers).map((g) => g.label)).toEqual(['nach 2 bis 3 Tagen', 'nach 8 bis 21 Tagen']);
  const [one] = byExpected(answers);
  expect(one!.n).toBe(80);
  expect(one!.expected).toBeCloseTo(0.9, 2);
});

it('the report has every day, deck, feature and error, readable as it is', () => {
  const text = reportText({
    about: ['Stand heute'],
    decks: [{ name: 'Bio', active: 40, fresh: 0, suspended: 2, examDays: 12, slipping: 3, why: whyForgotten(logs, cards, now) }],
    logs,
    answers,
    cpm: 3,
    used: ['Extra-Runde: 3-mal'],
    slips: [],
  });
  expect(text).toContain('Bio: 40 Karten, 0 davon neu, 2 ausgesetzt; Klausur in 12 Tagen');
  expect(text).toContain('ab 08 Uhr: 40 Karten, 40 Antworten, 4 noch nicht, 0 neu, 8 Min., 1 Runde\n');
  // 41 answers, one of them with the phone lying open: it counts 90 seconds.
  expect(text).toMatch(/ab 21 Uhr: 41 Karten, 41 Antworten, 21 noch nicht, 0 neu, 10 Min\., 2 Runden, 1 Pause\n/);
  expect(text).toContain('Über 90 s: 1, zusammen 5 Min.');
  expect(text).toContain('Urteil: eher ');
  expect(text).toMatch(/Fehler\nnichts$/);
  expect(text).not.toMatch(/undefined|NaN/);
});
