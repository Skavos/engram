import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rating, type Grade } from 'ts-fsrs';
import { createSession, currentCardId, isFinished, MAX_SEEN, recordAnswer, wrapUp } from '../../core/session';
import type { Card } from '../../core/types';
import { isDue, isNew, newFsrsCard, rate, retrievability } from '../../core/scheduler';
import { createRng } from '../../core/rng';
import { addDays, dayKey, learningDayKey } from '../../core/time';
import { db } from '../../db/db';
import { createCard, createDeck, recordReview, updateDeck, updateSettings } from '../../db/repo';
import { pauseRound, restOfRound, setRest } from '../paused';
import { goalOn, withProgress, type RoundTime } from '../goalRound';
import { deckDay, goalBudget, goalQueue, loadDashboard, loadDayContext, nextGoalBlock, roundTime, sessionQueue } from '../plan';

/** Can the plan be relied on? The whole way as the app goes it: plan, round, answers in the database, next plan. */
const START = new Date(2027, 0, 4, 17);

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  await Promise.all(db.tables.map((t) => t.clear()));
});

async function deckWith(cards: number, examIn?: number) {
  const deck = await createDeck(`Fach ${cards}`, 'theorie');
  if (examIn) await updateDeck(deck.id, { examDate: dayKey(addDays(START, examIn)) });
  for (let i = 0; i < cards; i++)
    await createCard({ deckId: deck.id, front: `F${i}`, back: 'x', topic: `T${i % 5}`, weight: ((i % 3) + 1) as 1 | 2 | 3 }, addDays(START, -1));
  return deck;
}

describe('a card left at „Noch nicht“ because the round was ended early', () => {
  /** One missed card, ten more learned with it, forty new ones waiting. */
  async function missedOne(examIn?: number) {
    const deck = await deckWith(50, examIn);
    const ids = (await db.cards.toArray()).map((c) => c.id);
    for (const [i, id] of ids.slice(0, 11).entries()) await recordReview(id, i === 0 ? Rating.Again : Rating.Good, 's', 5000, START);
    return { deck, missed: ids[0]! };
  }
  const next = async (at: Date, max?: number) => {
    const ctx = await loadDayContext(at);
    return goalQueue(ctx, ctx.decks[0]!, max).cards.map((c) => c.id);
  };

  it.each([['with an exam', 40], ['without one', undefined]] as const)('is in the next round, today and tomorrow, %s', async (_, examIn) => {
    const { missed } = await missedOne(examIn);
    const later = new Date(START.getTime() + 60 * 60_000);
    // Among the cards that are sure to come: the round ends by time, the end of the queue may not be reached.
    expect((await next(later, 10)).includes(missed)).toBe(true);
    expect((await next(addDays(START, 1), 10)).includes(missed)).toBe(true);
  });

  it('comes back however often it was missed today, but not before its step of minutes is over', async () => {
    const { missed } = await missedOne(40);
    for (let i = 1; i < 6; i++) await recordReview(missed, Rating.Again, 's', 5000, new Date(START.getTime() + i * 60_000));
    const due = (await db.cards.get(missed))!.fsrs.due;
    expect(due.getTime()).toBeGreaterThan(START.getTime() + 5 * 60_000);
    expect((await next(new Date(due.getTime() - 1000))).includes(missed)).toBe(false);
    expect((await next(due, 10)).includes(missed)).toBe(true);
    expect((await next(addDays(START, 1), 10)).includes(missed)).toBe(true);
  });
});

/** Known once is enough only if the card is back soon: before anything new, whatever the gain says. */
it.each([['with an exam', 40], ['without one', undefined]] as const)('a card known once comes back the next day, before new ones, %s', async (_, examIn) => {
  const deck = await deckWith(60, examIn);
  const ids = (await db.cards.toArray()).slice(0, 12).map((c) => c.id);
  for (const id of ids) await recordReview(id, Rating.Good, 's', 5000, START);
  const round = async (at: Date) => {
    const ctx = await loadDayContext(at);
    return goalQueue(ctx, ctx.decks.find((d) => d.id === deck.id)!, 12).cards.map((c) => c.id);
  };
  // Not the same evening …
  expect((await round(new Date(START.getTime() + 60 * 60_000))).filter((id) => ids.includes(id))).toEqual([]);
  // … but the next day, all of them.
  expect((await round(addDays(START, 1))).sort()).toEqual([...ids].sort());
});

it('the rest of a round that was ended early is offered on the same learning day only', async () => {
  const session = recordAnswer(createSession('s', 'd', 'goal', ['a', 'b', 'c']), 'a', Rating.Again);
  const route = { name: 'sprint', deckId: 'd', kind: 'goal' } as const;
  setRest({ route, round: { session }, card: { id: 'b', revealed: false, ms: 0 }, minutes: 2, day: learningDayKey(START) });
  // After midnight is still the same evening.
  for (const at of [START, new Date(2027, 0, 5, 1)]) expect(restOfRound(at)?.minutes).toBe(2);
  expect(restOfRound(new Date(2027, 0, 5, 5))).toBeNull();
  // The missed card is part of it.
  expect((restOfRound(START)!.round as { session: typeof session }).session.queue.slice(1)).toContain('a');
  setRest(null);
  pauseRound({ route, round: null, card: { id: 'b', revealed: false, ms: 0 } });
  expect(restOfRound(START)).toBeNull();
});

it('the minutes on the tabs add up to the plan of the day', async () => {
  await deckWith(60, 30);
  await deckWith(20, 50);
  await deckWith(9);
  await updateSettings({ dailyMinutes: 15, lastActiveAt: addDays(START, -1) });
  const { goal } = await loadDashboard(START);
  expect(goal.leftMinutes).toBeGreaterThan(5);
  expect(Object.values(goal.byDeck).reduce((a, b) => a + b, 0)).toBe(goal.leftMinutes);
});

describe('a round of the daily goal runs through, planned afresh every five minutes', () => {
  /** One whole round the way Sprint goes it. */
  async function goThrough(deckId: string, start: Date, known: (card: Card) => boolean, sec = 8) {
    const ctx = await loadDayContext(start);
    const deck = ctx.decks.find((d) => d.id === deckId)!;
    const { cards, mode, whole = true } = sessionQueue(ctx, deck, 'goal');
    const announced = (await loadDashboard(start)).options.find((o) => o.deck.id === deckId)!.minutes;
    let s: RoundTime = {
      deck, cards: new Map(ctx.cards.filter((c) => c.deckId === deckId).map((c) => [c.id, c])), cpm: ctx.cpm,
      session: createSession(`${start.getTime()}`, deckId, 'goal', cards.map((c) => c.id)),
      budgetMs: roundTime(ctx, deck), activeMs: 0, replanMs: goalBudget(ctx), whole, earlier: 0, progress: 0, reentry: mode === 'reentry',
    };
    let at = start;
    let plans = 0;
    while (!isFinished(s.session)) {
      const card = s.cards.get(currentCardId(s.session)!)!;
      const grade = known(card) ? Rating.Good : Rating.Again;
      s.cards.set(card.id, await recordReview(card.id, grade, s.session.id, sec * 1000, at));
      at = new Date(at.getTime() + sec * 1000);
      const next = withProgress(await goalOn({ ...s, session: recordAnswer(s.session, card.id, grade), activeMs: s.activeMs + sec * 1000 }, at));
      expect(next.progress).toBeGreaterThanOrEqual(s.progress);
      if (next.replanMs !== s.replanMs) plans++;
      s = next;
      expect(s.session.position).toBeLessThan(1000);
    }
    expect(s.progress).toBe(1);
    return { s, at, plans, announced, minutes: s.activeMs / 60_000 };
  }
  const missSome = (seed: number, share: number) => {
    const rng = createRng(seed);
    return () => rng() >= share;
  };

  it('takes the minutes on the button, ends with nothing left for the deck and no missed card open', async () => {
    const deck = await deckWith(300, 30);
    await updateSettings({ dailyMinutes: 30, lastActiveAt: addDays(START, -1) });
    const { s, at, plans, announced, minutes } = await goThrough(deck.id, START, missSome(3, 0.3));
    expect(announced).toBe(30);
    expect(plans).toBeGreaterThanOrEqual(5);
    expect(minutes).toBeGreaterThanOrEqual(30);
    expect(minutes).toBeLessThan(34); // the last missed cards still come back
    const last = new Map(s.session.answers.map((a) => [a.cardId, a.grade]));
    const seen = (id: string) => s.session.answers.filter((a) => a.cardId === id).length;
    for (const [id, grade] of last) expect(grade === Rating.Good || seen(id) >= MAX_SEEN).toBe(true);
    // Known today is done for today.
    for (const id of last.keys()) expect(s.session.answers.filter((a) => a.cardId === id && a.grade === Rating.Good)).toHaveLength(1);
    expect((await deckDay(deck, at)).open).toBe(false);
  });

  it('ends early if the deck holds no more for today', async () => {
    const deck = await deckWith(20, 30);
    await updateSettings({ dailyMinutes: 30, lastActiveAt: addDays(START, -1) });
    const { s, at, announced, minutes } = await goThrough(deck.id, START, missSome(5, 0.2));
    expect(new Set(s.session.answers.map((a) => a.cardId)).size).toBe(20);
    expect(Math.abs(minutes - announced)).toBeLessThan(2);
    expect(await nextGoalBlock(at)).toBeNull();
  });

  it('leaves the other deck its share and hands over to it', async () => {
    const [a, b] = [await deckWith(120, 25), await deckWith(80, 40)];
    await updateSettings({ dailyMinutes: 20, lastActiveAt: addDays(START, -1) });
    const { goal, options } = await loadDashboard(START);
    expect(Object.keys(goal.byDeck).sort()).toEqual([a.id, b.id].sort());
    const first = options[0]!;
    expect(first.minutes).toBe(goal.byDeck[first.deck.id]);
    const one = await goThrough(first.deck.id, START, missSome(9, 0.25));
    expect(one.minutes).toBeGreaterThan(first.minutes - 1);
    expect((await deckDay(first.deck, one.at)).open).toBe(false);
    // The other one gets what its tab said, not a smaller piece.
    const next = (await nextGoalBlock(one.at))!;
    expect(next.deck.id).not.toBe(first.deck.id);
    expect(Math.abs(next.minutes - goal.byDeck[next.deck.id]!)).toBeLessThanOrEqual(1);
    const two = await goThrough(next.deck.id, one.at, missSome(11, 0.25));
    expect(one.minutes + two.minutes).toBeGreaterThanOrEqual(19.5);
    expect(one.minutes + two.minutes).toBeLessThan(25);
    expect(await nextGoalBlock(two.at)).toBeNull();
  });

  it('few cards and enough time: every deck is finished in one go', async () => {
    const decks = [await deckWith(18, 25), await deckWith(12, 40), await deckWith(7, 60)];
    await updateSettings({ dailyMinutes: 25, lastActiveAt: addDays(START, -1) });
    let at = START;
    const order: string[] = [];
    for (let next = await nextGoalBlock(at); next; next = await nextGoalBlock(at)) {
      order.push(next.deck.id);
      // Slower than estimated, and every third answer missed.
      ({ at } = await goThrough(next.deck.id, at, missSome(order.length, 0.33), 12));
    }
    expect([...order].sort()).toEqual(decks.map((d) => d.id).sort());
  });

  it('starts gently after a pause: the first round stays short', async () => {
    const deck = await deckWith(200, 30);
    await updateSettings({ dailyMinutes: 30, lastActiveAt: addDays(START, -10) });
    const { announced, minutes, at } = await goThrough(deck.id, START, missSome(3, 0.1));
    expect(announced).toBe(5);
    expect(minutes).toBeLessThan(8);
    expect((await nextGoalBlock(at))!.minutes).toBeGreaterThan(20);
  });
});

it('three weeks of learning with broken-off rounds: nothing is lost, nothing comes too early', { timeout: 60_000 }, async () => {
  await deckWith(60, 21);
  await deckWith(30);
  await updateSettings({ dailyMinutes: 10, lastActiveAt: addDays(START, -1) });
  const rng = createRng(7);
  const firstDay = new Map<string, number>();
  for (let day = 0; day < 20; day++) {
    let at = addDays(START, day);
    for (let round = 0; round < 4; round++) {
      const block = await nextGoalBlock(at);
      if (!block) break;
      const ctx = await loadDayContext(at);
      const deck = ctx.decks.find((d) => d.id === block.deck.id)!;
      const { cards } = sessionQueue(ctx, deck, 'goal');
      const exam = deck.examDate && day >= 19;
      for (const c of cards) {
        // Only what is due or new, and nothing known today again – except right before the exam.
        if (!exam) expect(isNew(c.fsrs) || isDue(c.fsrs, at)).toBe(true);
        if (!exam) expect(ctx.goodToday.has(c.id)).toBe(false);
      }
      let session = createSession(`${day}-${round}`, deck.id, 'goal', cards.map((c) => c.id));
      const quitAt = rng() < 0.4 ? 3 + Math.floor(rng() * 10) : Infinity;
      for (let n = 0, ms = 0; !isFinished(session) && n < quitAt; n++) {
        const card = (await db.cards.get(currentCardId(session)!))!;
        if (isNew(card.fsrs)) firstDay.set(card.id, day);
        const known = rng() < (isNew(card.fsrs) ? 0.6 : Math.max(0.5, retrievability(card.fsrs, at)));
        await recordReview(card.id, known ? Rating.Good : Rating.Again, session.id, 8000, at);
        session = recordAnswer(session, card.id, known ? Rating.Good : Rating.Again);
        if ((ms += 8000) >= 300_000) session = wrapUp(session);
        at = new Date(at.getTime() + 9000);
      }
      at = new Date(at.getTime() + 15 * 60_000);
    }
  }
  const cards = await db.cards.toArray();
  const logs = await db.reviewLogs.toArray();
  const exam = (await db.decks.toArray()).find((d) => d.examDate)!;
  // The important cards of the exam deck came first.
  const day = (weight: number) => {
    const of = cards.filter((c) => c.deckId === exam.id && c.weight === weight).map((c) => firstDay.get(c.id) ?? 99);
    return of.reduce((a, b) => a + b, 0) / of.length;
  };
  expect(day(3)).toBeLessThanOrEqual(day(1));
  expect(Math.max(...cards.filter((c) => c.deckId === exam.id).map((c) => firstDay.get(c.id) ?? 99))).toBeLessThan(16);
  // Every schedule is exactly what its history says.
  for (const c of cards) {
    const own = logs.filter((l) => l.cardId === c.id).sort((a, b) => a.review.getTime() - b.review.getTime());
    const replayed = own.reduce((f, l) => rate(f, l.rating as Grade, l.review).card, newFsrsCard(c.createdAt));
    for (const key of ['reps', 'lapses', 'state', 'stability', 'difficulty'] as const) expect(c.fsrs[key]).toBe(replayed[key]);
    expect(c.fsrs.due).toEqual(replayed.due);
  }
});
