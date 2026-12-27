import { describe, expect, it } from 'vitest';
import { ADVICE_STEPS, ENOUGH, neededCards } from '../advice';
import { DAILY_CARDS_MAX, DAILY_CARDS_MIN, DAILY_CARDS_STEP } from '../goal';

/** Every card brings less than the one before. */
const curve = (need: number) => (n: number) => 1 - Math.exp(-n / need);

describe('how many cards a day are needed', () => {
  it('the least that comes close to the longest day', () => {
    expect(neededCards(curve(8))).toBe(40);
    expect(neededCards(curve(25))).toBe(120);
    expect(curve(25)(300) - curve(25)(120)).toBeLessThanOrEqual(ENOUGH);
    expect(curve(25)(300) - curve(25)(100)).toBeGreaterThan(ENOUGH);
  });
  it('the shortest day when nothing is to be gained, the longest when every card helps', () => {
    expect(neededCards(() => 0.97)).toBe(20);
    expect(neededCards((n) => n / 300)).toBe(300);
  });
  it('recommends only what the slider can be set to', () => {
    for (const n of ADVICE_STEPS) expect((n - DAILY_CARDS_MIN) % DAILY_CARDS_STEP).toBe(0);
    expect(Math.min(...ADVICE_STEPS)).toBe(DAILY_CARDS_MIN);
    expect(Math.max(...ADVICE_STEPS)).toBe(DAILY_CARDS_MAX);
  });
});
