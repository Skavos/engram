import { describe, expect, it } from 'vitest';
import { Rating, State } from 'ts-fsrs';
import { normalizeCue, planLine, shouldAskForCue } from '../habit';
import { isSurprisingMiss } from '../feedback';
import { newTopics, pretestQueue, PRETEST_SIZE } from '../pretest';
import { learningBalance, MIN_RECALL_SAMPLES, recallVerdict } from '../metrics';
import { addDays, addMs } from '../time';
import { newCard, reviewCard, T0 } from './helpers';

describe('Wenn-dann-Plan', () => {
  it('normalises the own phrase and builds one plan line', () => {
    expect(normalizeCue('  nach dem   Training. ')).toBe('Nach dem Training');
    expect(normalizeCue('   ')).toBeUndefined();
    expect(planLine('In der Bahn')).toBe('In der Bahn → ein Sprint');
  });
  it('asks exactly once', () => {
    expect(shouldAskForCue({})).toBe(true);
    expect(shouldAskForCue({ studyCueAsked: true })).toBe(false);
    expect(shouldAskForCue({ studyCue: 'Abends' })).toBe(false);
  });
});

describe('Hyperkorrektur', () => {
  it('treats a miss on a card that was expected to be recalled as a surprise', () => {
    const sure = reviewCard('a', { stability: 30, ago: 2 }).fsrs;
    const shaky = reviewCard('b', { stability: 2, ago: 10 }).fsrs;
    expect(isSurprisingMiss(sure, Rating.Again, T0)).toBe(true);
    expect(isSurprisingMiss(sure, Rating.Good, T0)).toBe(false);
    expect(isSurprisingMiss(shaky, Rating.Again, T0)).toBe(false);
    expect(isSurprisingMiss(newCard('c').fsrs, Rating.Again, T0)).toBe(false);
  });
});

describe('Vorab raten (Pretesting)', () => {
  const cards = [
    { ...newCard('a1', { topic: 'A', weight: 1, createdAt: T0 }) },
    { ...newCard('b1', { topic: 'B', weight: 1, createdAt: addMs(T0, 1) }) },
    { ...newCard('a2', { topic: 'A', weight: 3, createdAt: addMs(T0, 2) }) },
    { ...newCard('x', { createdAt: addMs(T0, 3) }) },
    { ...newCard('s', { topic: 'A', createdAt: addMs(T0, 4) }), suspended: true },
    reviewCard('old', { stability: 5, ago: 1, topic: 'A' }),
  ];
  it('lists the topics of not yet learned cards', () => {
    expect(newTopics(cards)).toEqual([
      { topic: 'A', count: 2 },
      { topic: 'B', count: 1 },
      { topic: null, count: 1 },
    ]);
  });
  it('picks new cards of the topic, most important first, never learned or suspended ones', () => {
    expect(pretestQueue(cards, 'A').map((c) => c.id)).toEqual(['a2', 'a1']);
    expect(pretestQueue(cards, null).map((c) => c.id)).toEqual(['x']);
    expect(pretestQueue(cards).map((c) => c.id)).toEqual(['a2', 'a1', 'b1', 'x']);
    const many = Array.from({ length: 25 }, (_, i) => newCard(`n${i}`, { createdAt: addMs(T0, i) }));
    expect(pretestQueue(many)).toHaveLength(PRETEST_SIZE);
  });
});

describe('Lernbilanz', () => {
  const now = addDays(T0, 27);
  const log = (day: number, rating: Rating, state = State.Review, durationMs = 6000) => ({
    review: addMs(addDays(T0, day), 60_000),
    rating,
    state,
    durationMs,
  });

  it('compares the real recall of reviews with the target', () => {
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
    expect(recallVerdict(0.8)).toBe('low');
    expect(recallVerdict(0.97)).toBe('high');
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
    slipping.fsrs = { ...slipping.fsrs, lapses: 5 };
    const fine = reviewCard('f', { stability: 10, ago: 1 });
    const b = learningBalance([], [slipping, fine, newCard('n')], now, 8);
    expect(b.leechShare).toBeCloseTo(0.5, 6);
    expect(b.daysPerWeek).toBeNull();
  });
});
