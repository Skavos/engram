import { describe, expect, it } from 'vitest';
import { createEmptyCard } from 'ts-fsrs';
import { contentChanged, isLeech, LEECH_LAPSES, lapsesSinceBaseline } from '../leech';

const card = (lapses: number, extra: { suspended?: boolean; lapseBaseline?: number } = {}) => ({
  fsrs: { ...createEmptyCard(new Date('2026-12-01')), lapses },
  suspended: extra.suspended ?? false,
  lapseBaseline: extra.lapseBaseline,
});

describe('leech', () => {
  it('marks a card after repeated lapses', () => {
    expect(isLeech(card(LEECH_LAPSES - 1))).toBe(false);
    expect(isLeech(card(LEECH_LAPSES))).toBe(true);
  });
  it('counts only lapses since the last edit or „Passt so“', () => {
    expect(lapsesSinceBaseline(card(6, { lapseBaseline: 5 }))).toBe(1);
    expect(isLeech(card(6, { lapseBaseline: 5 }))).toBe(false);
    expect(isLeech(card(5 + LEECH_LAPSES, { lapseBaseline: 5 }))).toBe(true);
  });
  it('ignores suspended cards', () => {
    expect(isLeech(card(10, { suspended: true }))).toBe(false);
  });
  it('treats only question, answer and steps as content', () => {
    const a = { front: 'F', back: 'B', steps: ['1', '2'] };
    expect(contentChanged(a, { ...a })).toBe(false);
    expect(contentChanged(a, { ...a, back: 'B2' })).toBe(true);
    expect(contentChanged(a, { ...a, steps: ['1', '3'] })).toBe(true);
  });
});
