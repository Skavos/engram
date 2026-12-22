import { describe, expect, it } from 'vitest';
import { isPractice, openChecked, restingIds, withAnswer, type CheckedCard } from '../checking';
import { GRADES } from '../scheduler';
import { newCard, reviewCard } from './helpers';

const learned = reviewCard('learned', { stability: 20, ago: 15 });
const fresh = newCard('fresh');
const checked: CheckedCard[] = [
  { id: 'learned', revised: true },
  { id: 'fresh', revised: false },
];

describe('Geprüfte Karten lernen', () => {
  it('serves what was checked, in that order, and only that', () => {
    const other = reviewCard('other', { stability: 5, ago: 9 });
    expect(openChecked([other, fresh, learned], checked).map((c) => c.id)).toEqual(['learned', 'fresh']);
    expect(openChecked([other, fresh, { ...learned, suspended: true }], checked).map((c) => c.id)).toEqual(['fresh']);
    expect(openChecked([fresh, learned], withAnswer(checked, 'learned', GRADES.good)).map((c) => c.id)).toEqual(['fresh']);
  });

  it('„Gewusst“ right after reading does not count for learned cards, everything else does', () => {
    expect(isPractice(learned, GRADES.good, checked)).toBe(true);
    expect(isPractice(learned, GRADES.easy, checked)).toBe(true);
    expect(isPractice(learned, GRADES.again, checked)).toBe(false);
    expect(isPractice(fresh, GRADES.good, checked)).toBe(false);
    expect(isPractice(learned, GRADES.good, [])).toBe(false);
    // Coming back after „Noch nicht“ it is an ordinary relearning step.
    expect(isPractice(learned, GRADES.good, withAnswer(checked, 'learned', GRADES.again))).toBe(false);
  });

  it('unchecked and just-read cards rest, new and missed ones do not', () => {
    expect([...restingIds(['waiting'], checked)].sort()).toEqual(['learned', 'waiting']);
    expect(restingIds([], withAnswer(checked, 'learned', GRADES.good)).has('learned')).toBe(true);
    expect(restingIds([], withAnswer(checked, 'learned', GRADES.again)).size).toBe(0);
  });
});
