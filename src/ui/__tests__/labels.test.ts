import { expect, it } from 'vitest';
import { amountLabel, enoughLabel, goOnLabel, startLabel, tomorrowLabel, toughLabel, weekLabel, decksToday, doneTitle, forecastLabel, goalDetail, goalTitle, mixLabel, todayTitle } from '../labels';

it('names what learning adds, but not if it is next to nothing', () => {
  expect(forecastLabel({ withPlan: 0.951, withoutReview: 0.78 })).toBe('In der Klausur weißt du etwa 95\u00a0%, ohne\u00a0Lernen 78\u00a0%');
  expect(forecastLabel({ withPlan: 0.9, withoutReview: 0.85 })).toContain('ohne\u00a0Lernen 85\u00a0%');
  for (const withoutReview of [0.86, 0.9, 0.91]) expect(forecastLabel({ withPlan: 0.9, withoutReview })).toBe('In der Klausur weißt du etwa 90\u00a0%');
});

it('says what is recommended, when it is done and what is extra', () => {
  const g = { reached: false, doneCards: 0, doneMinutes: 0, cards: 60, fresh: 8, minutes: 15, byDeck: {} };
  expect([goalTitle(g), goalDetail(g)]).toEqual(['Heute 60\u00a0Karten', 'Etwa 15 Min., 8 neue Karten']);
  expect(goalTitle({ ...g, doneCards: 5, cards: 55 })).toBe('Heute noch 55\u00a0Karten');
  expect(goalDetail({ ...g, fresh: 60 })).toBe('Etwa 15 Min., alles neu');
  expect([goalTitle({ ...g, cards: 1 }), goalDetail({ ...g, cards: 1, minutes: 1, fresh: 0 })]).toEqual(['Heute 1\u00a0Karte', 'Etwa 1 Min.']);
  const done = { ...g, reached: true, doneCards: 60, doneMinutes: 15, minutes: 0, cards: 0, fresh: 0 };
  expect([goalTitle(done), goalDetail(done)]).toEqual(['60\u00a0Karten in etwa 15 Min.', null]);
  expect(goalTitle({ ...done, doneCards: 0, doneMinutes: 0 })).toBe('Heute ist nichts eingeplant.');
  expect([tomorrowLabel(g), tomorrowLabel(done)]).toEqual(['Morgen etwa 60\u00a0Karten, 8 davon neu', 'Morgen ist nichts dran.']);
  expect(mixLabel({ due: 6, fresh: 0, early: 4 })).toBe('6 fällig, 4 vorgezogen');
});

it('the start page says in its headline what today asks for', () => {
  const goal = { reached: false, doneCards: 0, doneMinutes: 0, cards: 60, fresh: 8, minutes: 15, byDeck: {} };
  const p = { hasCards: true, goalReached: false, reentry: false, goal };
  expect(todayTitle(p)).toBe('Heute 60\u00a0Karten');
  expect(todayTitle({ ...p, goal: { ...goal, doneCards: 48, cards: 12 } })).toBe('Noch 12\u00a0Karten');
  expect(todayTitle({ ...p, goalReached: true, goal: { ...goal, reached: true } })).toBe('Heute geschafft.');
  // No number after a pause (§3.5), none if there is nothing to learn.
  expect(todayTitle({ ...p, reentry: true })).toBe('Heute');
  expect(todayTitle({ ...p, hasCards: false })).toBe('Heute');
  expect(todayTitle({ ...p, goal: { ...goal, reached: true } })).toBe('Heute');
});

it('a round that was ended early is not called „geschafft“, and nobody is blamed for it', () => {
  expect(doneTitle({ kind: 'goal', returned: false })).toBe('Runde geschafft.');
  expect(doneTitle({ kind: 'goal', returned: false, early: true })).toBe('Runde beendet.');
  expect(doneTitle({ kind: 'goal', returned: false, day: {} })).toBe('Für heute geschafft.');
  expect(doneTitle({ kind: 'extra', returned: false })).toBe('Extra-Runde geschafft.');
  expect(doneTitle({ kind: 'extra', returned: false, day: {} })).toBe('Extra-Runde geschafft.');
  expect(doneTitle({ kind: 'extra', returned: false, early: true })).toBe('Extra-Runde beendet.');
});

it('names the decks of today only when there is something to tell', () => {
  expect(decksToday({ learned: 1, of: 2 })).toBe('Heute 1 von 2 Fächern');
  expect(decksToday({ learned: 1, of: 2, open: 'Bio' })).toBe('Heute 1 von 2 Fächern, offen: Bio');
  expect(decksToday({ learned: 0, of: 1, open: 'Bio' })).toBeNull();
  expect(decksToday({ learned: 0, of: 2 })).toBeNull();
  expect(decksToday({ learned: 1, of: 1 })).toBeNull();
});

it('the week never exceeds its denominator', () => {
  expect(weekLabel(4)).toBe('4 von 5 Tagen');
  expect(weekLabel(7)).toBe('7 Tage');
});

it('every button that starts or goes on says how many cards follow', () => {
  expect(startLabel({ kind: 'goal', count: 96 })).toBe('Runde starten (96\u00a0Karten)');
  expect(startLabel({ kind: 'extra', count: 1 })).toBe('Extra-Runde starten (1\u00a0Karte)');
  expect([goOnLabel(12), goOnLabel(12, 'Bio')]).toEqual(['Weiter (12\u00a0Karten)', 'Weiter mit Bio (12\u00a0Karten)']);
});

it('says what more cards a day would add, and also when more is next to nothing', () => {
  const a = { cards: 200, recall: 0.862, now: 0.8 };
  expect(amountLabel(100, a)).toBe('Mit bis zu 200\u00a0Karten am Tag wüsstest du in der Klausur etwa 6 von 100 mehr.');
  expect(amountLabel(100, { ...a, cards: 80, recall: 0.78 })).toBe('Bis zu 100\u00a0Karten am Tag reichen, mehr brächte kaum etwas.');
  expect(amountLabel(100, { ...a, recall: 0.81 })).toContain('reichen');
  expect(enoughLabel(100, a)).toBe('Empfohlen sind 200, dann weißt du etwa 86\u00a0%.');
  expect(enoughLabel(200, a)).toBe('Das reicht, mehr brächte kaum etwas.');
  expect(toughLabel(1, 'Biologie')).toBe('1 Karte in Biologie wird immer wieder vergessen.');
  expect(toughLabel(6, 'Biologie')).toBe('6 Karten in Biologie werden immer wieder vergessen.');
});
