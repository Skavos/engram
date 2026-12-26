import { describe, expect, it } from 'vitest';
import { noteShare, noteTones, shownShare, shownTones } from '../shownDay';

describe('what of today was seen last', () => {
  it('is kept within a learning day and forgotten at 4 in the morning', () => {
    const evening = new Date(2027, 0, 6, 23);
    expect(shownShare(evening)).toBeUndefined();
    noteShare(0.4, evening);
    noteTones(['sky'], evening);
    const late = new Date(2027, 0, 7, 3, 30);
    expect([shownShare(late), shownTones(late)]).toEqual([0.4, ['sky']]);
    const morning = new Date(2027, 0, 7, 4, 30);
    expect([shownShare(morning), shownTones(morning)]).toEqual([undefined, undefined]);
  });
});
