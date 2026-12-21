import { db, type MediaRow } from './db';

export async function saveMedia(rows: MediaRow[]): Promise<void> {
  await db.media.bulkPut(rows);
}

/**
 * Drops pictures no card shows any more. Compares by name inside the texts, so when in doubt a
 * picture stays.
 */
export async function pruneMedia(): Promise<number> {
  return db.transaction('rw', [db.cards, db.drafts, db.media], async () => {
    const names = await db.media.toCollection().primaryKeys();
    if (!names.length) return 0;
    const texts: string[] = [];
    const add = (c: { front: string; back: string; explanation?: string; steps?: string[] }) => {
      for (const t of [c.front, c.back, c.explanation, ...(c.steps ?? [])]) if (t?.includes('![')) texts.push(t);
    };
    await db.cards.each(add);
    await db.drafts.each(add);
    const all = texts.join('\n');
    const unused = names.filter((n) => !all.includes(n) && !all.includes(encodeURI(n)));
    await db.media.bulkDelete(unused);
    return unused.length;
  });
}
