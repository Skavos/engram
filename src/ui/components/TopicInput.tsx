import { useId } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { knownTopics } from '../../core/topics';
import { inputClass } from './ui';

/** Offers the topics the deck already has, so the same one is not written in two ways. */
export function TopicInput({ deckId, value, onChange }: { deckId: string; value: string; onChange: (v: string) => void }) {
  const list = useId();
  const topics = useLiveQuery(async () => knownTopics(await db.cards.where('deckId').equals(deckId).toArray()), [deckId]) ?? [];
  return (
    <>
      <input aria-label="Thema" list={list} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={list}>
        {topics.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
    </>
  );
}
