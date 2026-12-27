import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { Rating } from '../../core/scheduler';
import { loadDashboard, todaysGoal } from '../../ui/plan';
import { mixLabel } from '../../ui/labels';
import { stepOf, takeBack } from '../../ui/lastStep';
import { db } from '../db';
import { createCard, createDeck, getSettings, recordPractice, recordReview, updateCard, updateSettings } from '../repo';

const at = (day: number, h: number, min = 0) => new Date(2027, 0, day, h, min);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

it('an answer taken back leaves no trace, a text edited since stays', async () => {
  const deck = await createDeck('Bio', 'theorie');
  const input = { deckId: deck.id, front: 'f', back: 'b', weight: 1 as const };
  const card = await createCard(input, at(1, 9));
  await updateSettings({ lastActiveAt: at(1, 9) });
  const first = await recordReview(card.id, Rating.Good, 's', 1000, at(5, 9));
  const step = await stepOf({ round: null, card: first, sessionId: 's', ms: 900, checked: [] });
  expect(step.lastActiveAt).toEqual(at(5, 9));
  await recordReview(card.id, Rating.Again, 's', 900, at(5, 10));
  await updateCard(card.id, { ...input, back: 'besser' });
  expect(await takeBack(step)).toBe(true);
  expect(await db.cards.get(card.id)).toMatchObject({ back: 'besser', fsrs: first.fsrs });
  expect((await db.reviewLogs.toArray()).map((l) => [l.rating, l.durationMs])).toEqual([[Rating.Good, 1000]]);
  expect((await getSettings()).lastActiveAt).toEqual(at(5, 9));
  // Answers that do not count for the schedule go back as well.
  await recordPractice(card.id, 's', 500, at(5, 11));
  expect(await takeBack(step)).toBe(true);
  expect(await db.reviewLogs.count()).toBe(1);
});

it('only answers of this round, and nothing if the card is gone', async () => {
  const deck = await createDeck('Bio', 'theorie');
  const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 });
  await recordReview(card.id, Rating.Good, 'other', 1000);
  const step = await stepOf({ round: null, card, sessionId: 's', ms: 1, checked: [] });
  expect(await takeBack(step)).toBe(false);
  expect(await db.reviewLogs.count()).toBe(1);
  await db.cards.clear();
  expect(await takeBack({ ...step, sessionId: 'other' })).toBe(false);
});

it('today: what is recommended shrinks to nothing, the rest is extra', async () => {
  const deck = await createDeck('Bio', 'theorie');
  await updateSettings({ maxMinutes: 15 });
  const cards = [];
  for (let i = 0; i < 40; i++) cards.push(await createCard({ deckId: deck.id, front: `f${i}`, back: 'b', weight: 1 }, at(1, 9)));
  // Without an exam 20 new cards a day.
  expect(await todaysGoal(at(5, 9))).toEqual({ reached: false, doneMinutes: 0, leftMinutes: 3, cards: 20, fresh: 20, extraMinutes: 0, byDeck: { [deck.id]: 3 } });
  for (const c of cards.slice(0, 4)) await recordReview(c.id, Rating.Easy, 's', 60_000, at(5, 9));
  expect(await todaysGoal(at(5, 10))).toMatchObject({ reached: false, doneMinutes: 4, cards: 16, fresh: 16 });
  for (const c of cards.slice(4, 20)) await recordReview(c.id, Rating.Easy, 's', 55_000, at(5, 10));
  const plan = await loadDashboard(at(5, 11));
  expect(plan.goalReached).toBe(true);
  expect(plan.goal).toMatchObject({ reached: true, doneMinutes: 19, leftMinutes: 0, extraMinutes: 4 });
  expect(plan.options[0]).toMatchObject({ kind: 'extra', count: 10 });
  expect(mixLabel(plan.options[0]!.mix!)).toBe('10 neu');
});

it('decks learned today: the total stays the same all day and leaves out decks with nothing to do', async () => {
  const [bio, mathe, leer] = [await createDeck('Bio', 'theorie'), await createDeck('Mathe', 'mint'), await createDeck('Leer', 'theorie')];
  const add = async (deckId: string, n: number) => Promise.all(Array.from({ length: n }, (_, i) => createCard({ deckId, front: `${deckId}${i}`, back: 'b', weight: 1 }, at(4, 9))));
  const cards = await add(bio.id, 30);
  const [sum] = await add(mathe.id, 3);
  const today = async (h: number) => (await loadDashboard(at(5, h))).week;
  expect((await today(9)).today).toEqual({ learned: 0, of: 2 });
  // Today's minutes and new cards are used up by the first deck.
  for (const c of cards) await recordReview(c.id, Rating.Good, 's', 60_000, at(5, 10));
  expect(await today(11)).toMatchObject({ count: 1, today: { learned: 1, of: 2, open: 'Mathe' } });
  await recordReview(sum!.id, Rating.Good, 's', 1000, at(5, 12));
  const week = await today(13);
  expect(week.today).toEqual({ learned: 2, of: 2 });
  // 5 Jan 2027 is a Tuesday.
  expect(week.tones.map((t) => t.length)).toEqual([0, 2, 0, 0, 0, 0, 0]);
  expect([...week.tones[1]!].sort()).toEqual([bio.tone, mathe.tone].sort());
  expect(leer.tone).toBeDefined();
});
