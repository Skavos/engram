import { expect, it } from 'vitest';
import { forecastLabel } from '../labels';

it('names what learning adds, but not if it is next to nothing', () => {
  expect(forecastLabel({ withPlan: 0.951, withoutReview: 0.78 })).toBe('Am Klausurtag abrufbar: mit Lernen etwa 95 %, ohne 78 %');
  expect(forecastLabel({ withPlan: 0.9, withoutReview: 0.85 })).toContain('ohne 85 %');
  for (const withoutReview of [0.86, 0.9, 0.91]) expect(forecastLabel({ withPlan: 0.9, withoutReview })).toBe('Am Klausurtag etwa 90 % abrufbar');
});
