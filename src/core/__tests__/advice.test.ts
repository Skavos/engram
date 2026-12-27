import { describe, expect, it } from 'vitest';
import { adviseMinutes } from '../advice';
import { usualMinutes } from '../metrics';
import { Rating, State } from '../scheduler';
import { learningBalance } from '../metrics';

/** Every minute brings less than the one before. */
const curve = (need: number) => (m: number) => 1 - Math.exp(-m / need);

describe('how many minutes a day to recommend', () => {
  it('takes the least that comes close to the longest day', () => {
    const few = adviseMinutes(curve(3), 20);
    expect(few).toEqual({ minutes: 15, enough: true });
    const some = adviseMinutes(curve(7), 20);
    expect(some).toEqual({ minutes: 25, enough: true });
    expect(curve(7)(60) - curve(7)(25)).toBeLessThanOrEqual(0.03);
    expect(curve(7)(60) - curve(7)(20)).toBeGreaterThan(0.03);
  });
  it('goes up in small steps from what is really learned, and says that more would help', () => {
    expect(adviseMinutes(curve(40), 19)).toEqual({ minutes: 30, enough: false });
    expect(adviseMinutes(curve(40), 31)).toEqual({ minutes: 40, enough: false });
    expect(adviseMinutes((m) => m / 60, 58)).toEqual({ minutes: 60, enough: true });
    // Little or nothing learned yet: never below the usual start.
    for (const usual of [null, 3]) expect(adviseMinutes(curve(40), usual)).toEqual({ minutes: 25, enough: false });
  });
  it('stays at the shortest day when nothing is to be gained', () => {
    expect(adviseMinutes(() => 0.97, 40)).toEqual({ minutes: 10, enough: true });
  });
});

it('what is usual are the learning days before today', () => {
  const now = new Date(2027, 0, 20, 18);
  const log = (day: number, minutes: number) =>
    Array.from({ length: minutes }, () => ({ review: new Date(2027, 0, day, 10), rating: Rating.Good, state: State.Review, durationMs: 60_000, due: new Date(2027, 0, day - 3, 10), stability: 3 }));
  const logs = [...log(2, 50), ...log(15, 20), ...log(17, 10), ...log(19, 30), ...log(20, 3)];
  expect(usualMinutes(logs, now, 8)).toBeCloseTo(20, 6);
  expect(usualMinutes(log(19, 30), now, 8)).toBeNull();
  expect(learningBalance(logs, [], now, 8).minutesPerDay).toBeCloseTo(113 / 5, 6);
});
