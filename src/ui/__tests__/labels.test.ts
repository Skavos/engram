import { expect, it } from 'vitest';
import { decksToday, forecastLabel, goalDetail, goalTitle, mixLabel } from '../labels';

it('names what learning adds, but not if it is next to nothing', () => {
  expect(forecastLabel({ withPlan: 0.951, withoutReview: 0.78 })).toBe('Am Klausurtag abrufbar: mit Lernen etwa 95\u00a0%, ohne\u00a078\u00a0%');
  expect(forecastLabel({ withPlan: 0.9, withoutReview: 0.85 })).toContain('ohne\u00a085\u00a0%');
  for (const withoutReview of [0.86, 0.9, 0.91]) expect(forecastLabel({ withPlan: 0.9, withoutReview })).toBe('Am Klausurtag etwa 90\u00a0% abrufbar');
});

it('says what is recommended, when it is done and what is extra', () => {
  const g = { reached: false, doneMinutes: 0, leftMinutes: 15, cards: 60, fresh: 8, extraMinutes: 0 };
  expect([goalTitle(g), goalDetail(g)]).toEqual(['Empfohlen: 15 Min.', 'Etwa 60 Karten, davon 8 neu']);
  expect(goalTitle({ ...g, doneMinutes: 5, leftMinutes: 10 })).toBe('Empfohlen: noch 10 Min.');
  expect(goalDetail({ ...g, cards: 1, fresh: 0 })).toBe('Etwa 1 Karte');
  const done = { ...g, reached: true, doneMinutes: 15, leftMinutes: 0, cards: 0, fresh: 0 };
  expect([goalTitle(done), goalDetail(done)]).toEqual(['15 Min. gelernt', 'Das war das Empfohlene. Alles Weitere ist extra.']);
  expect(goalTitle({ ...done, doneMinutes: 20, extraMinutes: 5 })).toBe('20 Min. gelernt, davon 5 extra');
  expect(goalTitle({ ...done, doneMinutes: 0 })).toBe('Heute ist nichts empfohlen.');
  expect(mixLabel({ due: 6, fresh: 0, early: 4 })).toBe('6 fällig, 4 vorgezogen');
});

it('names the decks of today only when there is something to tell', () => {
  expect(decksToday({ learned: 1, of: 2 })).toBe('Heute 1 von 2 Fächern');
  expect(decksToday({ learned: 1, of: 2, open: 'Bio' })).toBe('Heute 1 von 2 Fächern, offen: Bio');
  expect(decksToday({ learned: 0, of: 1, open: 'Bio' })).toBeNull();
  expect(decksToday({ learned: 0, of: 2 })).toBeNull();
  expect(decksToday({ learned: 1, of: 1 })).toBeNull();
});
