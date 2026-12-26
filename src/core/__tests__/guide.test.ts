import { describe, expect, it } from 'vitest';
import { Rating, State } from 'ts-fsrs';
import { CUE_PRESETS, normalizeCue, planLine, planMoments, shouldAskForCue } from '../habit';
import { learningBalance, MIN_RECALL_SAMPLES, recallVerdict } from '../metrics';
import { addDays, addMs } from '../time';
import { newCard, reviewCard, T0 } from './helpers';

describe('Wenn-dann-Plan', () => {
  it('normalises the own phrase and builds one plan line', () => {
    expect(normalizeCue('  nach dem   Training. ')).toBe('Nach dem Training');
    expect(normalizeCue('   ')).toBeUndefined();
    expect(planLine('In der Bahn')).toBe('In der Bahn: eine Runde');
  });
  it('names a second moment for days without the first', () => {
    expect(planLine('In der Bahn', 'Nach dem Frühstück')).toBe('In der Bahn, sonst nach dem Frühstück');
    expect(planLine('In der Bahn', undefined)).toBe('In der Bahn: eine Runde');
    expect(planLine('Abends', 'Abends')).toBe('Abends: eine Runde');
    for (const p of CUE_PRESETS) expect(planMoments('Beim Kaffee', p)).toMatch(/, sonst [a-z]/);
    // Nouns keep their capital, also when they only begin like one of the small words.
    expect(planMoments('Abends', 'Mittagspause')).toBe('Abends, sonst Mittagspause');
    expect(planMoments('Abends', 'Vormittag im Park')).toBe('Abends, sonst Vormittag im Park');
  });
  it('asks exactly once', () => {
    expect(shouldAskForCue({})).toBe(true);
    expect(shouldAskForCue({ studyCueAsked: true })).toBe(false);
    expect(shouldAskForCue({ studyCue: 'Abends' })).toBe(false);
  });
});

describe('Lernbilanz', () => {
  it('counts later learning days, not rounded 24-hour intervals', () => {
    const sample = (a: Date, b: Date) => Array.from({ length: 30 }, () => ({ ...log(2, Rating.Good), due: a, review: b }));
    const evening = new Date(2027, 0, 6, 21);
    const morning = new Date(2027, 0, 7, 7);
    expect(learningBalance(sample(new Date(2027, 0, 6, 6), evening), [], now, 8).recall).toBeNull();
    expect(learningBalance(sample(evening, morning), [], now, 8).recall?.n).toBe(30);
  });

  const now = addDays(T0, 27);
  const log = (day: number, rating: Rating, state = State.Review, durationMs = 6000) => ({
    review: addMs(addDays(T0, day), 60_000),
    rating,
    state,
    durationMs,
    // Planned for 90 %: as many days since the review before as the memory was stable.
    due: addMs(addDays(T0, day - 5), 60_000),
    stability: 5,
  });

  it('compares the real recall of reviews with what was expected of them', () => {
    const logs = [
      ...Array.from({ length: 45 }, (_, i) => log(i % 20, Rating.Good)),
      ...Array.from({ length: 5 }, (_, i) => log(i, Rating.Again)),
      // learning steps and new cards do not count towards recall
      ...Array.from({ length: 20 }, (_, i) => log(i, Rating.Again, State.Learning)),
    ];
    const b = learningBalance(logs, [], now, 8);
    expect(b.recall?.n).toBe(50);
    expect(b.recall?.rate).toBeCloseTo(0.9, 6);
    expect(b.recall?.verdict).toBe('ok');
    expect(b.recall?.expected).toBeCloseTo(0.9, 3);
    expect(recallVerdict(0.8, 0.9)).toBe('low');
    expect(recallVerdict(0.97, 0.9)).toBe('high');
  });

  it('going through a whole deck early does not make the intervals look too short', () => {
    const early = Array.from({ length: 98 }, (_, i) => ({ ...log(i % 20, i % 49 ? Rating.Good : Rating.Again), stability: 40 }));
    const b = learningBalance(early, [], now, 8);
    expect(b.recall?.rate).toBeGreaterThan(0.97);
    expect(b.recall?.verdict).toBe('ok');
  });

  it('leaves out repeats on the same day and reviews from Anki, which come without a stability', () => {
    const sameDay = Array.from({ length: 40 }, () => ({ ...log(3, Rating.Good), due: addDays(T0, 3) }));
    const anki = Array.from({ length: 40 }, () => ({ ...log(3, Rating.Good), stability: 0 }));
    expect(learningBalance([...sameDay, ...anki], [], now, 8).recall).toBeNull();
  });

  it('stays quiet with too few reviews', () => {
    const logs = Array.from({ length: MIN_RECALL_SAMPLES - 1 }, (_, i) => log(i % 10, Rating.Good));
    expect(learningBalance(logs, [], now, 8).recall).toBeNull();
  });

  it('counts learning days per week and minutes per learning day', () => {
    // 20 learning days in 4 weeks, 10 cards of 6 s each = 1 min per day
    const days = Array.from({ length: 28 }, (_, d) => d).filter((d) => d % 7 < 5);
    const logs = days.flatMap((d) => Array.from({ length: 10 }, () => log(d, Rating.Good)));
    const b = learningBalance(logs, [], now, 8);
    expect(b.daysPerWeek).toBeCloseTo(5, 6);
    expect(b.minutesPerDay).toBeCloseTo(1, 6);
  });

  it('reports the share of learned cards that keep slipping', () => {
    const slipping = reviewCard('l', { stability: 1, ago: 1 });
    const fine = reviewCard('f', { stability: 10, ago: 1 });
    const b = learningBalance([], [slipping, fine, newCard('n')], now, 8, new Map([[slipping.id, 2]]));
    expect(b.leechShare).toBeCloseTo(0.5, 6);
    expect(b.daysPerWeek).toBeNull();
  });
});
