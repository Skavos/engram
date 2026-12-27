import { expect, it } from 'vitest';
import { advisedLabel, timeLabel, toughLabel, weekLabel, decksToday, doneTitle, forecastLabel, goalDetail, goalTitle, mixLabel, todayTitle } from '../labels';

it('names what learning adds, but not if it is next to nothing', () => {
  expect(forecastLabel({ withPlan: 0.951, withoutReview: 0.78 })).toBe('Am Klausurtag abrufbar: mit Lernen etwa 95\u00a0%, ohne\u00a078\u00a0%');
  expect(forecastLabel({ withPlan: 0.9, withoutReview: 0.85 })).toContain('ohne\u00a085\u00a0%');
  for (const withoutReview of [0.86, 0.9, 0.91]) expect(forecastLabel({ withPlan: 0.9, withoutReview })).toBe('Am Klausurtag etwa 90\u00a0% abrufbar');
});

it('says what is recommended, when it is done and what is extra', () => {
  const g = { reached: false, doneMinutes: 0, leftMinutes: 15, cards: 60, fresh: 8, extraMinutes: 0, byDeck: {} };
  expect([goalTitle(g), goalDetail(g)]).toEqual(['Heute 15 Min.', 'Etwa 60 Karten, davon 8 neu']);
  expect(goalTitle({ ...g, doneMinutes: 5, leftMinutes: 10 })).toBe('Heute noch 10 Min.');
  expect(goalDetail({ ...g, cards: 1, fresh: 0 })).toBe('Etwa 1 Karte');
  const done = { ...g, reached: true, doneMinutes: 15, leftMinutes: 0, cards: 0, fresh: 0 };
  expect([goalTitle(done), goalDetail(done)]).toEqual(['15 Min. gelernt', 'Tagesplan geschafft. Alles Weitere ist extra.']);
  expect(goalTitle({ ...done, doneMinutes: 20, extraMinutes: 5 })).toBe('20 Min. gelernt, davon 5 extra');
  expect(goalTitle({ ...done, doneMinutes: 0 })).toBe('Heute ist nichts eingeplant.');
  expect(mixLabel({ due: 6, fresh: 0, early: 4 })).toBe('6 fällig, 4 vorgezogen');
});

it('the start page says in its headline what today asks for', () => {
  const goal = { reached: false, doneMinutes: 0, leftMinutes: 15, cards: 60, fresh: 8, extraMinutes: 0, byDeck: {} };
  const p = { hasCards: true, goalReached: false, reentry: false, goal };
  expect(todayTitle(p)).toBe('Heute 15\u00a0Min.');
  expect(todayTitle({ ...p, goal: { ...goal, doneMinutes: 5, leftMinutes: 10 } })).toBe('Noch 10\u00a0Min.');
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

it('shows only a meaningful comparison and never exceeds the weekly denominator', () => {
  expect(advisedLabel(15, 0.7, { minutes: 25, recall: 0.75 })).toBe('Mit 25 Min. pro Lerntag etwa 75\u00a0%');
  expect(advisedLabel(15, 0.8, { minutes: 25, recall: 0.84 })).toBeNull();
  expect(advisedLabel(30, 0.8, { minutes: 25, recall: 0.9 })).toBeNull();
  expect(advisedLabel(60, 0.8)).toBeNull();
  expect(weekLabel(4)).toBe('4 von 5 Tagen');
  expect(weekLabel(7)).toBe('7 Tage');
});

it('says what the recommended minutes would add, and also when more is next to nothing', () => {
  const a = { minutes: 30, enough: true, recall: 0.862, now: 0.8 };
  expect(timeLabel(20, a)).toBe('Mit 30\u00a0Min. am Tag wüsstest du in der Klausur etwa 6 von 100 Karten mehr.');
  expect(timeLabel(20, { ...a, minutes: 15, recall: 0.78 })).toBe('20\u00a0Min. am Tag reichen, mehr brächte kaum etwas.');
  expect(timeLabel(20, { ...a, recall: 0.81 })).toContain('reichen');
  expect(timeLabel(20, { ...a, minutes: 20, enough: false, recall: 0.8 })).toBeNull();
  expect(toughLabel(1, 'Biologie')).toBe('1 Karte in Biologie hakt immer wieder.');
  expect(toughLabel(6, 'Biologie')).toBe('6 Karten in Biologie haken immer wieder.');
});
