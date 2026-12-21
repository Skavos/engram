import { afterEach, describe, expect, it } from 'vitest';
import { configureScheduler, newFsrsCard, parseWeights, rate, retrievability, GRADES } from '../scheduler';
import { DAY_MS } from '../time';

// Parameters as Anki shows them (FSRS-6, 21 values), optimised on ~2600 reviews.
const ANKI =
  '0.1018, 0.6116, 2.1270, 6.1500, 6.5816, 0.6697, 3.1275, 0.0219, 1.7263, 0.2167, 0.6523, 1.5418, 0.0515, 0.3257, 1.7418, 0.6014, 1.8729, 0.7252, 0.1103, 0.0875, 0.1176';

afterEach(() => configureScheduler(undefined));

describe('own FSRS parameters', () => {
  it('reads Anki’s comma list', () => {
    const r = parseWeights(ANKI);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.w).toHaveLength(21);
  });

  it('rejects wrong counts and non-numbers with a readable message', () => {
    expect(parseWeights('0.1, 0.2, 0.3')).toEqual({ ok: false, error: expect.stringContaining('3 Zahlen') });
    expect(parseWeights('0.1, abc')).toMatchObject({ ok: false });
    expect(parseWeights('   ')).toMatchObject({ ok: false });
  });

  it('accepts older FSRS-5 lists (19 values) and migrates them', () => {
    const w19 = ANKI.split(',').slice(0, 19).join(',');
    const r = parseWeights(w19);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.w).toHaveLength(21);
  });

  it('uses the imported values: first „Gewusst“ gives stability w[2]', () => {
    const now = new Date('2026-03-01T10:00:00Z');
    const r = parseWeights(ANKI);
    if (!r.ok) throw new Error('parse');
    configureScheduler(r.w);
    const after = rate(newFsrsCard(now), GRADES.good, now).card;
    expect(after.stability).toBeCloseTo(2.127, 3);
  });

  it('keeps R(t = S) = 0.9 with the imported decay', () => {
    const now = new Date('2026-03-01T10:00:00Z');
    const r = parseWeights(ANKI);
    if (!r.ok) throw new Error('parse');
    configureScheduler(r.w);
    const card = rate(newFsrsCard(now), GRADES.good, now).card;
    const at = new Date(now.getTime() + card.stability * DAY_MS);
    expect(retrievability(card, at)).toBeCloseTo(0.9, 6);
  });

  it('falls back to default parameters', () => {
    const now = new Date('2026-03-01T10:00:00Z');
    configureScheduler(undefined);
    const after = rate(newFsrsCard(now), GRADES.good, now).card;
    expect(after.stability).not.toBeCloseTo(2.127, 3);
  });
});
