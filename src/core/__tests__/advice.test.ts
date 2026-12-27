import { describe, expect, it } from 'vitest';
import { ENOUGH, neededMinutes } from '../advice';

/** Every minute brings less than the one before. */
const curve = (need: number) => (m: number) => 1 - Math.exp(-m / need);

describe('how many minutes a day are needed', () => {
  it('the least that comes close to the longest day', () => {
    expect(neededMinutes(curve(3))).toBe(15);
    expect(neededMinutes(curve(7))).toBe(35);
    expect(curve(7)(60) - curve(7)(35)).toBeLessThanOrEqual(ENOUGH);
    expect(curve(7)(60) - curve(7)(30)).toBeGreaterThan(ENOUGH);
  });
  it('the shortest day when nothing is to be gained, the longest when every minute helps', () => {
    expect(neededMinutes(() => 0.97)).toBe(10);
    expect(neededMinutes((m) => m / 60)).toBe(60);
  });
});
