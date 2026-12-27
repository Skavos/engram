import { describe, expect, it } from 'vitest';
import { Rating, type Grade } from 'ts-fsrs';
import { carryOn, createSession, currentCardId, isFinished, layoutSession, MIX_GROUP, mixNearby, recordAnswer, RELEARN_GAP, resumeSession, roundProgress, skipCurrent, wrapUp, type SessionState } from '../session';
import { retrievability } from '../scheduler';
import type { SchedCard } from '../types';
import { newCard, reviewCard, T0 } from './helpers';

function play(s: SessionState, grades: Record<string, Grade[]>): SessionState {
  const seen: Record<string, number> = {};
  let guard = 0;
  while (!isFinished(s) && guard++ < 100) {
    const id = currentCardId(s)!;
    const n = seen[id] ?? 0;
    seen[id] = n + 1;
    const grade = grades[id]?.[n] ?? grades[id]?.at(-1) ?? Rating.Good;
    s = recordAnswer(s, id, grade);
  }
  return s;
}

describe('Session-Ablauf (§3.6)', () => {
  it('a session with mistakes ends on a card that was answered wrong before', () => {
    const s = play(createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd', 'e']), {
      b: [Rating.Again, Rating.Good],
    });
    const last = s.answers.at(-1)!;
    expect(last.cardId).toBe('b');
    expect(last.grade).not.toBe(Rating.Again);
    expect(s.answers.slice(0, -1).some((a) => a.cardId === 'b' && a.grade === Rating.Again)).toBe(true);
  });

  it('also when the very last card fails, the session still ends on a repeated failed card', () => {
    const s = play(createSession('s', 'd', 'goal', ['a', 'b', 'c']), {
      a: [Rating.Again, Rating.Good],
      c: [Rating.Again, Rating.Good],
    });
    const last = s.answers.at(-1)!;
    const failedBefore = s.answers.slice(0, -1).filter((x) => x.grade === Rating.Again).map((x) => x.cardId);
    expect(failedBefore).toContain(last.cardId);
    expect(last.grade).toBe(Rating.Good);
  });

  it('without mistakes nothing is appended', () => {
    const s = play(createSession('s', 'd', 'goal', ['a', 'b']), {});
    expect(s.answers.map((a) => a.cardId)).toEqual(['a', 'b']);
  });

  it('a round of one card is over as soon as it is known, like any other', () => {
    const s = play(createSession('s', 'd', 'goal', ['a']), { a: [Rating.Again, Rating.Again, Rating.Again, Rating.Again, Rating.Again, Rating.Good] });
    expect(isFinished(s)).toBe(true);
    expect(s.answers.map((x) => x.grade)).toEqual([...Array.from({ length: 5 }, () => Rating.Again), Rating.Good]);
  });

  it('layout: safe warm-up first, then the first 3 new cards of a topic back to back, rest mixed', () => {
    const reviews: SchedCard[] = [
      reviewCard('shaky1', { stability: 2, ago: 5 }),
      reviewCard('shaky2', { stability: 3, ago: 6 }),
      reviewCard('safe1', { stability: 30, ago: 3 }),
      reviewCard('shaky3', { stability: 2, ago: 4 }),
      reviewCard('safe2', { stability: 20, ago: 4 }),
      reviewCard('shaky4', { stability: 4, ago: 7 }),
    ];
    const news = [
      newCard('m1', { topic: 'Gedächtnis' }),
      newCard('m2', { topic: 'Gedächtnis' }),
      newCard('w1', { topic: 'Wahrnehmung' }),
      newCard('m3', { topic: 'Gedächtnis' }),
      newCard('m4', { topic: 'Gedächtnis' }),
    ];
    const out = layoutSession([...reviews, ...news], T0, { warmup: true }).map((c) => c.id);
    expect(out.length).toBe(11);
    expect(out.slice(0, 2)).toEqual(['safe1', 'safe2']);
    for (const id of out.slice(0, 2)) {
      expect(retrievability(reviews.find((c) => c.id === id)!.fsrs, T0)).toBeGreaterThanOrEqual(0.8);
    }
    const i = out.indexOf('m1');
    expect(out.slice(i, i + 3)).toEqual(['m1', 'm2', 'm3']);
    // m4 (4th card of the topic) is not glued to the block
    expect(out.indexOf('m4')).toBeGreaterThan(i + 3);
  });
});

describe('skipCurrent (Karte ausgesetzt)', () => {
  it('still ends on a repeat of a failed card when the last card gets suspended', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b']);
    s = recordAnswer(s, 'a', Rating.Again);
    s = skipCurrent(s); // b suspended
    expect(currentCardId(s)).toBe('a');
    s = recordAnswer(s, 'a', Rating.Good);
    expect(isFinished(s)).toBe(true);
  });

  it('never brings a suspended card back as the final repeat', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b']);
    s = recordAnswer(s, 'a', Rating.Again);
    s = recordAnswer(s, 'b', Rating.Good); // → a appended
    expect(currentCardId(s)).toBe('a');
    s = skipCurrent(s); // a suspended now
    expect(isFinished(s)).toBe(true);
  });
});

describe('In-session relearning', () => {
  it('a missed card comes back after a few other cards, not only at the end', () => {
    const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const s = play(createSession('s', 'd', 'goal', q), { a: [Rating.Again, Rating.Good] });
    const order = s.answers.map((x) => x.cardId);
    expect(order.indexOf('a', 1)).toBe(1 + RELEARN_GAP);
    // …and, per §3.6, the session still ends on it once more
    expect(order.length).toBe(q.length + 2);
    expect(order.at(-1)).toBe('a');
  });

  it('keeps coming back until recalled once, however often that takes', () => {
    const q = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p'];
    const s = play(createSession('s', 'd', 'goal', q), { a: [Rating.Again, Rating.Again, Rating.Good] });
    expect(s.answers.filter((x) => x.cardId === 'a').map((x) => x.grade).slice(0, 3)).toEqual([Rating.Again, Rating.Again, Rating.Good]);
    const hard = play(createSession('s', 'd', 'goal', q), { a: [...Array.from({ length: 9 }, (): Grade => Rating.Again), Rating.Good] });
    expect(hard.answers.filter((x) => x.cardId === 'a').map((x) => x.grade).slice(0, 10).lastIndexOf(Rating.Again)).toBe(8);
    expect(hard.answers.at(-1)).toEqual({ cardId: 'a', grade: Rating.Good });
  });
});

describe('resumeSession (nach dem Bearbeiten)', () => {
  const started = () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd']);
    s = recordAnswer(s, 'a', Rating.Again);
    return recordAnswer(s, 'b', Rating.Good);
  };
  it('goes on with the same card, answers and repeats', () => {
    const s = started();
    expect(resumeSession(s, () => true)).toEqual(s);
  });
  it('goes on with the next card when the edited one is gone', () => {
    const s = resumeSession(started(), (id) => id !== 'c');
    expect(currentCardId(s)).toBe('d');
    expect(s.answers).toHaveLength(2);
  });
  it('never brings back a missed card that is gone, and ends when nothing is left', () => {
    expect(isFinished(resumeSession(started(), () => false))).toBe(true);
  });
});

describe('roundProgress', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);
  it('moves with every answer, also after a missed one, and is full exactly at the end', () => {
    for (const missEvery of [2, 3, 4, 7, 1000]) {
      let s = createSession('s', 'd', 'all', ids(40));
      let last = roundProgress(s);
      expect(last).toBe(0);
      for (let i = 1; !isFinished(s); i++) {
        s = recordAnswer(s, currentCardId(s)!, i % missEvery ? Rating.Good : Rating.Again);
        expect(roundProgress(s)).toBeGreaterThan(last);
        last = roundProgress(s);
        expect(last === 1).toBe(isFinished(s));
      }
    }
  });
  it('goes on where the round was left', () => {
    let s = createSession('s', 'd', 'all', ids(60));
    expect(roundProgress(s, 40)).toBeCloseTo(0.4);
    s = recordAnswer(s, 'c0', Rating.Good);
    expect(roundProgress(s, 40)).toBeCloseTo(0.41);
  });
});

describe('carryOn (the rest of a round, planned afresh)', () => {
  it('replaces what is to come, keeps the missed ones where they were and offers nothing twice', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
    s = recordAnswer(s, 'a', Rating.Again);
    s = recordAnswer(s, 'b', Rating.Good);
    const wait = s.queue.indexOf('a', s.position) - s.position;
    const next = carryOn(s, ['x', 'c', 'a', 'y', 'z', 'v', 'w']);
    expect(next.queue.slice(0, next.position)).toEqual(s.queue.slice(0, s.position));
    expect(next.queue.slice(next.position).filter((id) => id !== 'a')).toEqual(['x', 'c', 'y', 'z', 'v', 'w']);
    expect(next.queue.indexOf('a', next.position) - next.position).toBe(wait);
  });
  it('with nothing more planned only the missed ones are left, or it is finished', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c']);
    s = recordAnswer(s, 'a', Rating.Again);
    s = recordAnswer(s, 'b', Rating.Good);
    expect(carryOn(s, []).queue.slice(s.position)).toEqual(['a']);
    let known = createSession('s', 'd', 'goal', ['a', 'b']);
    known = recordAnswer(known, 'a', Rating.Good);
    expect(isFinished(carryOn(known, []))).toBe(true);
  });
});

describe('wrapUp (Zeit um)', () => {
  it('ends right after the current answer when nothing was missed', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c']);
    s = recordAnswer(s, 'a', Rating.Good);
    s = wrapUp(s);
    expect(isFinished(s)).toBe(true);
  });
  it('still ends on a repeat of a missed card', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd']);
    s = recordAnswer(s, 'a', Rating.Again);
    s = recordAnswer(s, 'b', Rating.Good);
    s = wrapUp(s);
    expect(currentCardId(s)).toBe('a');
    s = recordAnswer(s, 'a', Rating.Good);
    expect(isFinished(s)).toBe(true);
  });
  /** Answers until the round is over; time has been up since the first of these answers. */
  const finish = (s: SessionState, grade: (id: string) => Grade) => {
    s = wrapUp(s);
    for (let i = 0; !isFinished(s) && i < 50; i++) {
      const id = currentCardId(s)!;
      s = wrapUp(recordAnswer(s, id, grade(id)));
    }
    return s;
  };
  it('brings back every missed card until it was known once, and no other card', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
    for (const id of ['a', 'b', 'c']) s = recordAnswer(s, id, Rating.Again);
    s = recordAnswer(s, 'd', Rating.Good);
    let missB = true;
    s = finish(s, (id) => (id === 'b' && missB ? ((missB = false), Rating.Again) : Rating.Good));
    expect(isFinished(s)).toBe(true);
    expect(s.answers.slice(4).map((a) => a.cardId)).toEqual(['a', 'b', 'c', 'b']);
  });
  it('never ends with a card still missed', () => {
    let s = createSession('s', 'd', 'goal', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    s = recordAnswer(s, 'a', Rating.Again);
    let n = 0;
    s = finish(s, () => (++n < 12 ? Rating.Again : Rating.Good));
    expect(isFinished(s)).toBe(true);
    expect(s.answers.filter((x) => x.cardId === 'a')).toHaveLength(13);
  });
});

describe('mixed order (§10)', () => {
  const cards = Array.from({ length: 35 }, (_, i) => reviewCard(`c${i}`, { stability: 10, ago: 10 }));
  const ids = (list: { id: string }[]) => list.map((c) => c.id);
  const after = (list: string[]) => new Set(list.slice(1).map((id, i) => `${list[i]}>${id}`));

  it('stays the same until it is learned, then the neighbours are others', () => {
    const first = ids(mixNearby(cards));
    expect(ids(mixNearby(cards))).toEqual(first);
    const learned = cards.map((c) => ({ ...c, fsrs: { ...c.fsrs, reps: c.fsrs.reps + 1 } }));
    const second = after(ids(mixNearby(learned)));
    expect([...after(first)].filter((pair) => second.has(pair)).length).toBeLessThan(8);
  });

  it('what matters most still comes first', () => {
    const mixed = ids(mixNearby(cards));
    for (let i = 0; i < cards.length; i += MIX_GROUP) {
      expect(new Set(mixed.slice(i, i + MIX_GROUP))).toEqual(new Set(ids(cards.slice(i, i + MIX_GROUP))));
    }
  });

  it('the gentle start after a pause keeps its order', () => {
    expect(ids(layoutSession(cards, T0, { warmup: false, keepOrder: true }))).toEqual(ids(cards));
  });
});
