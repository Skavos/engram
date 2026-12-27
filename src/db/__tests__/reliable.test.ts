import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { examGain } from '../../core/priority';
import { eligibleCards } from '../../core/queue';
import { isDue, newFsrsCard, rate, Rating, State } from '../../core/scheduler';
import type { Card } from '../../core/types';
import { deckDay, forecastInput, loadDayContext, deckMetric, nextGoalBlock, loadDashboard, todaysGoal, tomorrowPreview } from '../../ui/plan';
import { addDays, dayKey } from '../../core/time';
import { exportBackup, restoreBackup } from '../backup';
import type { ReviewLogEntry } from '../../core/types';
import { db } from '../db';
import { createCard, createDeck, deleteDeck, getSettings, recordReview, updateCard, updateSettings } from '../repo';

/** What the learner relies on: nothing is missed, nothing is lost. */

const at = (day: number, h: number, min = 0) => new Date(2027, 0, day, h, min);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

/** In review since the evening of 4 January, next one a day later. */
function eveningCard() {
  let c = newFsrsCard(at(4, 21));
  while (c.state !== State.Review || c.scheduled_days !== 1) c = rate(c, c.state === State.Review ? Rating.Again : Rating.Good, at(4, 21)).card;
  return c;
}

describe('due days', () => {
  it('a card learned in the evening is there the next morning, but not in the same night', () => {
    const c = eveningCard();
    expect(c.due.getTime()).toBeGreaterThanOrEqual(at(5, 21).getTime());
    expect(isDue(c, at(5, 3, 59))).toBe(false);
    expect(isDue(c, at(5, 7))).toBe(true);
  });

  it('steps of minutes keep their time', () => {
    const c = rate(newFsrsCard(at(4, 9)), Rating.Good, at(4, 9)).card;
    expect(c.state).toBe(State.Learning);
    expect(isDue(c, at(4, 9, 5))).toBe(false);
    expect(isDue(c, at(4, 9, 10))).toBe(true);
  });

  it('the start page offers it in the morning', async () => {
    const deck = await createDeck('Bio', 'theorie');
    const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 }, at(1, 9));
    await db.cards.update(card.id, { fsrs: eveningCard() });
    expect((await loadDashboard(at(5, 7))).options.map((o) => [o.kind, o.count])).toEqual([['goal', 1]]);
    expect((await nextGoalBlock(at(5, 7)))?.count).toBe(1);
  });
});

it('a clock that was ahead does not block a card', () => {
  const c = { ...eveningCard(), last_review: at(20, 12) };
  const next = rate(c, Rating.Good, at(6, 12)).card;
  expect(next.last_review).toEqual(at(6, 12));
  expect(next.due.getTime()).toBeGreaterThan(at(6, 12).getTime());
});

it('two settings changed at the same time are both kept', async () => {
  await Promise.all([updateSettings({ fsrsWeights: [1] }), updateSettings({ maxCards: 120 }), updateSettings({ studyCue: 'x' })]);
  expect(await getSettings()).toMatchObject({ fsrsWeights: [1], maxCards: 120, studyCue: 'x' });
});

it('a card moved to another deck keeps its history when the old deck goes', async () => {
  const [a, b] = [await createDeck('A', 'theorie'), await createDeck('B', 'theorie')];
  const input = { deckId: a.id, front: 'f', back: 'b', weight: 1 as const };
  const [moved, stays] = [await createCard(input), await createCard({ ...input, front: 'g' })];
  for (const c of [moved, stays]) await recordReview(c.id, Rating.Good, 's', 1000);
  await updateCard(moved.id, { ...input, deckId: b.id });
  await deleteDeck(a.id);
  expect((await db.cards.toArray()).map((c) => c.id)).toEqual([moved.id]);
  expect((await db.reviewLogs.toArray()).map((l) => [l.cardId, l.deckId])).toEqual([[moved.id, b.id]]);
});

describe('backup', () => {
  it('is asked for after a week', async () => {
    const deck = await createDeck('Bio', 'theorie');
    await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 }, at(1, 9));
    expect((await loadDashboard(at(7, 9))).backupHint).toBe(null);
    expect((await loadDashboard(at(8, 7))).backupHint).toBe('never');
    await updateSettings({ lastBackupAt: at(8, 20) });
    expect((await loadDashboard(at(14, 21))).backupHint).toBe(null);
    expect((await loadDashboard(at(15, 7))).backupHint).toBe('old');
  });

  it('brings everything back: every table, every field', async () => {
    const deck = { ...(await createDeck('Bio', 'mint', '2027-02-01')), tone: 'lime' as const };
    await db.decks.put(deck);
    const full: Required<Card> = {
      id: 'c', deckId: deck.id, front: 'f ![](x.png)', back: 'b', explanation: 'e', source: { doc: 'd', page: 3 }, topic: 't', cardType: 'steps',
      steps: ['1', '2'], weight: 3, fsrs: eveningCard(), suspended: false, createdAt: at(1, 9), lapseBaseline: 2, freshSince: at(3, 9), noteId: 'n', ankiKey: 'k#1', ankiHash: 'h',
    };
    await db.cards.add(full);
    await recordReview('c', Rating.Good, 's', 1000, at(5, 9));
    await db.drafts.add({ id: 'd', deckId: deck.id, front: 'n', back: 'm', source: { doc: 'd' }, topic: 't', cardType: 'method', steps: undefined, revises: 'c', split: true, keeps: 'c', weight: 2, why: 'w', importedAt: at(5, 9) });
    await db.media.add({ name: 'x.png', type: 'image/png', bytes: new Uint8Array([0, 200, 255]) });
    await updateSettings({ maxCards: 90, maxMinutes: 25, fineGrades: true, studyCue: 'Bahn', studyCueAsked: true, geminiApiKey: 'secret' });
    const all = async () => {
      const [decks, cards, logs, drafts, media] = await Promise.all([db.decks.toArray(), db.cards.toArray(), db.reviewLogs.toArray(), db.drafts.toArray(), db.media.toArray()]);
      const { lastBackupAt: _, geminiApiKey: _key, geminiModel: _model, ...settings } = await getSettings();
      return JSON.parse(JSON.stringify({ decks, cards, logs: logs.map(({ id: _id, ...l }) => l), drafts, media: media.map((m) => [m.name, m.type, [...m.bytes]]), settings })) as unknown;
    };
    const before = await all();
    const json = await exportBackup();
    expect(json).not.toContain('secret');
    await Promise.all(db.tables.map((t) => t.clear()));
    expect(await restoreBackup(json)).toEqual({ ok: true, cards: 1, decks: 1 });
    expect(await all()).toEqual(before);
    expect(eligibleCards(await db.cards.toArray(), at(30, 9))).toHaveLength(1); // dates are dates again
  });

  it('the old goal of a day does not become the limit, neither on the phone nor from an older backup', async () => {
    await createDeck('Bio', 'theorie');
    await db.settings.put({ key: 'settings', dailyMinutes: 20 } as never);
    expect((await getSettings()).maxCards).toBe(200);
    const json = JSON.parse(await exportBackup()) as { settings: Record<string, unknown> };
    expect(json.settings).toMatchObject({ dailyMinutes: 20 });
    delete json.settings.maxCards;
    expect((await restoreBackup(JSON.stringify(json))).ok).toBe(true);
    expect((await getSettings()).maxCards).toBe(200);
    await updateSettings({ maxCards: 80 });
    await restoreBackup(await exportBackup());
    expect((await getSettings()).maxCards).toBe(80);
  });

  it('a limit once set in minutes counts on as cards, on the phone and from an older backup', async () => {
    await createDeck('Bio', 'theorie');
    await db.settings.put({ key: 'settings', dailyMinutes: 20, maxMinutes: 30 } as never);
    expect((await getSettings()).maxCards).toBe(130);
    const json = JSON.parse(await exportBackup()) as { settings: Record<string, unknown> };
    delete json.settings.maxCards;
    expect((await restoreBackup(JSON.stringify(json))).ok).toBe(true);
    expect(await getSettings()).toMatchObject({ maxCards: 130, maxMinutes: 30 });
  });

  it('is not handed out if it could not be read back', async () => {
    const deck = await createDeck('Bio', 'theorie');
    const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 });
    await db.cards.update(card.id, { 'fsrs.stability': NaN });
    await expect(exportBackup()).rejects.toThrow('stability');
  });
});

describe('known today is done for today', () => {
  const learn = async (exam?: string) => {
    const deck = await createDeck('Bio', 'theorie', exam);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await createCard({ deckId: deck.id, front: `f${i}`, back: 'b', weight: 1 }, at(1, 9, i))).id);
    for (const [i, id] of ids.entries()) await recordReview(id, Rating.Good, 's', 6000, at(5, 9, i));
    return ids;
  };

  it.each([undefined, '2027-02-20'])('„Heute geschafft“ stays, also after the ten-minute step (exam: %s)', async (exam) => {
    await learn(exam);
    expect((await loadDashboard(at(5, 9, 30))).goalReached).toBe(true);
    expect(await nextGoalBlock(at(5, 9, 30))).toBeNull();
    expect((await nextGoalBlock(at(6, 7)))?.count).toBe(5);
  });

  it('a card not known the last time comes back', async () => {
    const ids = await learn();
    await recordReview(ids[2]!, Rating.Again, 's2', 6000, at(5, 10));
    expect((await nextGoalBlock(at(5, 11)))?.cards.map((c) => c.id)).toEqual([ids[2]]);
  });

  it('right before the exam everything shaky may come again', async () => {
    await learn('2027-01-07');
    expect((await nextGoalBlock(at(5, 9, 30)))?.count).toBe(5);
  });
});

describe('several decks share the minutes', () => {
  const days = (n: number) => dayKey(addDays(at(5, 8), n));
  /** `n` cards of one deck, due on 5 January with this stability or up to `spread` days more. */
  const fill = async (name: string, n: number, least: number, exam?: string, spread = 1) => {
    const deck = await createDeck(name, 'theorie', exam);
    for (let i = 0; i < n; i++) {
      const stability = least + (i % spread);
      const c = await createCard({ deckId: deck.id, front: `${name} ${i}`, back: 'b', weight: 1 }, at(1, 9, i % 60));
      await db.cards.update(c.id, {
        fsrs: { ...eveningCard(), state: State.Review, learning_steps: 0, stability, last_review: addDays(at(4, 21), -stability), due: at(5, 7), scheduled_days: stability },
      });
    }
    return deck;
  };

  it('with the same exam date both get their turn on the same day, not one deck all the time', async () => {
    await updateSettings({ maxCards: 45 });
    const [a, b] = [await fill('A', 200, 3, days(40), 20), await fill('B', 150, 3, days(40), 20)];
    const turns: string[] = [];
    for (let block = 0; block < 3; block++) {
      const now = at(5, 9 + block);
      const next = await nextGoalBlock(now);
      expect((await loadDashboard(now)).options[0]!.deck.id).toBe(next!.deck.id);
      turns.push(next!.deck.id);
      for (const [i, c] of next!.cards.slice(0, 40).entries()) await recordReview(c.id, Rating.Good, `s${block}`, 7500, at(5, 9 + block, Math.floor(i / 8)));
    }
    expect(new Set(turns)).toEqual(new Set([a.id, b.id]));
    expect(await nextGoalBlock(at(5, 13))).toBeNull();
  });

  it('right before an exam that deck goes first, after its exam last', async () => {
    const [soon, over, open] = [await fill('soon', 12, 30, days(2)), await fill('over', 60, 3, days(-1)), await fill('open', 40, 6)];
    expect((await loadDashboard(at(5, 9))).options.map((o) => o.deck.id)).toEqual([soon.id, open.id, over.id]);
  });

  it('tomorrow is worked out like today, new cards included', async () => {
    const deck = await createDeck('Bio', 'theorie', days(40));
    for (let i = 0; i < 30; i++) await createCard({ deckId: deck.id, front: `f${i}`, back: 'b', weight: 1 }, at(1, 9, i));
    const today = await todaysGoal(at(5, 9));
    expect(today).toMatchObject({ cards: 30, fresh: 30 });
    expect(await tomorrowPreview(at(5, 9))).toEqual(today);
  });

  it('without an exam the number after a round counts new cards and looks as far ahead as the curves', async () => {
    const deck = await fill('A', 1, 6);
    await createCard({ deckId: deck.id, front: 'n', back: 'b', weight: 1 }, at(1, 9));
    const before = deckMetric(deck, await db.cards.toArray(), at(5, 9));
    expect(before.label).toBe('Das weißt du in 30 Tagen noch, ohne weiter zu lernen');
    const fresh = (await db.cards.toArray()).find((c) => c.front === 'n')!;
    await recordReview(fresh.id, Rating.Good, 's', 1000, at(5, 9));
    expect(deckMetric(deck, await db.cards.toArray(), at(5, 9)).value!).toBeGreaterThan(before.value!);
  });
});

describe('the shared limit of a day', () => {
  it('previews the slider value today too, subtracting the cards done before sharing what is left', async () => {
    const a = await createDeck('A', 'theorie', '2027-01-05');
    const b = await createDeck('B', 'theorie', '2027-01-08');
    for (const deck of [a, b]) await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 });
    const done = Array.from({ length: 36 }, (_, i) => ({ cardId: `${i}`, sessionId: 's', rating: Rating.Good }) as unknown as ReviewLogEntry);
    const ctx = { ...await loadDayContext(at(4, 17)), cpm: 3, logsToday: [...done, ...done] };
    expect(forecastInput(ctx, a, 30)?.todayRemaining).toBe(0);
    expect(forecastInput(ctx, a, 60)).toMatchObject({ todayRemaining: 12, msPerAnswer: 20_000 });
    expect(forecastInput(ctx, b, 60)?.todayRemaining).toBe(12);
    expect(forecastInput(ctx, a, 90)?.todayRemaining).toBe(27);
  });

  it('compares pieces of the same size, not the larger deck with the smaller', async () => {
    for (const [name, n, weight] of [['large', 60, 1], ['important', 30, 2]] as const) {
      const d = await createDeck(name, 'theorie', '2027-01-18');
      const card = await createCard({ deckId: d.id, front: 'f', back: 'b', weight }, at(4, 7));
      await db.cards.bulkAdd(Array.from({ length: n - 1 }, (_, i) => ({ ...card, id: name + i })));
    }
    const now = at(4, 9);
    expect((await loadDashboard(now)).options[0]?.deck.name).toBe('important');
    expect((await nextGoalBlock(now))?.deck.name).toBe('important');
  });

  it('excludes reviews from a clock set ahead from today and the week, keeping the data', async () => {
    const d = await createDeck('A', 'theorie');
    const card = await createCard({ deckId: d.id, front: 'f', back: 'b', weight: 1 }, at(4, 7));
    const updated = await recordReview(card.id, Rating.Good, 's', 6000, at(5, 9));
    expect((await loadDayContext(at(4, 9))).logsToday).toHaveLength(0);
    expect((await loadDashboard(at(4, 9))).week.count).toBe(0);
    expect((await todaysGoal(at(5, 9))).doneCards).toBe(1);
    expect(Number.isFinite(examGain(updated, at(4, 9), at(8, 9)))).toBe(true);
  });
});

describe('what a day did for a deck', () => {
  it('compares with the cards as they were before the first answer of the day, not of the round', async () => {
    const deck = await createDeck('Bio', 'theorie', '2027-01-20');
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const card = await createCard({ deckId: deck.id, front: `f${i}`, back: 'b', weight: 1 }, at(1, 9));
      ids.push(card.id);
      if (i < 4) for (const d of [1, 2]) await recordReview(card.id, Rating.Good, 'old', 1000, at(d, 9));
    }
    await updateCard(ids[3]!, { ...(await db.cards.get(ids[3]!))!, front: 'f3' });
    const morning = await db.cards.toArray();
    const before = deckMetric(deck, morning, at(6, 9)).value!;

    await recordReview(ids[0]!, Rating.Good, 'a', 60_000, at(6, 9));
    await recordReview(ids[1]!, Rating.Again, 'a', 60_000, at(6, 9, 1));
    await recordReview(ids[1]!, Rating.Good, 'a', 60_000, at(6, 9, 5));
    const mid = await deckDay(deck, at(6, 9, 6));
    expect(mid).toMatchObject({ open: true, repeated: 2, forgottenIds: [ids[1]] });

    await recordReview(ids[4]!, Rating.Again, 'b', 60_000, at(6, 12));
    const day = await deckDay(deck, at(6, 12, 1));
    expect(day.before.value).toBeCloseTo(deckMetric(deck, morning, at(6, 12, 1)).value!, 10);
    expect(day.before.value).toBeCloseTo(before, 10);
    expect(day.after.value!).toBeGreaterThan(before);
    // A new card is not forgotten.
    expect(day).toMatchObject({ repeated: 2, forgottenIds: [ids[1]] });
    expect(day.outlook.curves).toHaveLength(3);
  });

  it('is through with it when the plan holds nothing more, long before the limit', async () => {
    const deck = await createDeck('Bio', 'theorie', '2027-01-20');
    const card = await createCard({ deckId: deck.id, front: 'f', back: 'b', weight: 1 }, at(1, 9));
    expect((await deckDay(deck, at(6, 9))).open).toBe(true);
    await recordReview(card.id, Rating.Good, 'a', 5000, at(6, 9));
    expect((await deckDay(deck, at(6, 9, 1))).open).toBe(false);
  });
});
