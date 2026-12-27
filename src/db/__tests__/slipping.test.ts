import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { Rating, State } from '../../core/scheduler';
import { addDays } from '../../core/time';
import type { ReviewLogEntry } from '../../core/types';
import { db } from '../db';
import { createCard, createDeck, keepCard, slippingOf, updateCard, whyOf } from '../repo';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

/** 40 cards asked on five days, a day after they were learned; the first three are missed every time. */
async function deckWithThreeHardCards() {
  const now = new Date();
  const deck = await createDeck('Biologie', 'theorie');
  const rng = createRng(4);
  const cards = [];
  for (let i = 0; i < 40; i++) cards.push(await createCard({ deckId: deck.id, front: `Frage ${i}`, back: `Antwort ${i}`, weight: 1 }, addDays(now, -20)));
  const logs = cards.flatMap(({ id }, i) =>
    [12, 9, 6, 3, 1].map((ago) => {
      const review = addDays(now, -ago);
      return { cardId: id, deckId: deck.id, sessionId: 's', rating: i < 3 || rng() < 0.06 ? Rating.Again : Rating.Good, state: State.Review, review, due: addDays(review, -1), stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0 };
    }),
  );
  await db.reviewLogs.bulkAdd(logs as unknown as ReviewLogEntry[]);
  return { deck, hard: cards.slice(0, 3).map((c) => c.id) };
}
const slipping = async () => [...(await slippingOf(await db.cards.toArray())).keys()].sort();

it('cards that do not stick are marked in the first weeks already, until reworded or kept as they are', async () => {
  const { deck, hard } = await deckWithThreeHardCards();
  expect((await whyOf(deck.id)).verdict).toBe('cards');
  expect(await slipping()).toEqual([...hard].sort());
  expect((await slippingOf(await db.cards.toArray())).get(hard[0]!)).toBe(4);

  const card = (await db.cards.get(hard[0]!))!;
  await updateCard(card.id, { ...card, topic: 'Zellen' }); // same wording: the history still counts
  expect(await slipping()).toHaveLength(3);
  await updateCard(card.id, { ...card, front: 'Neu gefragt' });
  await keepCard(hard[1]!);
  expect(await slipping()).toEqual([hard[2]]);
  await db.cards.update(hard[2]!, { suspended: true });
  expect(await slipping()).toEqual([]);
});
