import { describe, expect, it } from 'vitest';
import { hiddenStepCount, splitSteps } from '../steps';

describe('Lösungsweg mit Ausblenden (backward fading)', () => {
  it('hides the last step first, then more with growing mastery, never the first', () => {
    expect(hiddenStepCount(4, 0)).toBe(1);
    expect(hiddenStepCount(4, 1)).toBe(1);
    expect(hiddenStepCount(4, 2)).toBe(2);
    expect(hiddenStepCount(4, 4)).toBe(3);
    expect(hiddenStepCount(4, 40)).toBe(3);
    expect(hiddenStepCount(1, 5)).toBe(0);
  });

  it('splits steps into shown and hidden in order', () => {
    expect(splitSteps(['a', 'b', 'c'], 0)).toEqual({ shown: ['a', 'b'], hidden: ['c'] });
    expect(splitSteps(['a', 'b', 'c'], 9)).toEqual({ shown: ['a'], hidden: ['b', 'c'] });
  });
});
