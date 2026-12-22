import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { knownTopics, topicKey, topicName } from '../../core/topics';
import { Chip, inputClass } from './ui';

/** Topics the deck already has are one tap; a new one is typed. */
export function TopicInput({ deckId, value, onChange }: { deckId: string; value: string; onChange: (v: string) => void }) {
  const topics = useLiveQuery(async () => knownTopics(await db.cards.where('deckId').equals(deckId).sortBy('createdAt')), [deckId]) ?? [];
  return (
    <>
      {topics.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {topics.map((t) => (
            <Chip key={t} active={topicKey(t) === topicKey(value)} onClick={() => onChange(t)}>
              {topicName(t)}
            </Chip>
          ))}
        </div>
      )}
      <input aria-label="Thema" className={inputClass} placeholder="Neues Thema" value={value} onChange={(e) => onChange(e.target.value)} />
    </>
  );
}
