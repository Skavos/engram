import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { isLeech } from '../../core/leech';
import { isNew } from '../../core/scheduler';
import { topicName, type TopicGroup } from '../../core/topics';
import type { Card } from '../../core/types';
import { roundLabel } from '../labels';
import { plainPreview } from '../markdown';
import { deckRound } from '../plan';
import { navigate } from '../router';
import { Link, noticeAction, Row, SecondaryButton } from './ui';
import { WeightDots } from './WeightDots';

export function CardList({ cards, topics }: { cards: Card[]; /** Name the topic of each card. */ topics?: boolean }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {cards.map((c) => (
        <li key={c.id}>
          <Link to={{ name: 'cardEdit', id: c.id }} className="flex min-h-14 items-start gap-3 py-3">
            <span className="flex-1">
              <span className={`block ${c.suspended ? 'text-muted' : ''}`}>{plainPreview(c.front, 90)}</span>
              <span className="block text-sm text-muted">
                {[topics && c.topic && topicName(c.topic), c.suspended ? 'ausgesetzt' : isLeech(c) ? 'hakt' : null].filter(Boolean).join(', ')}
              </span>
            </span>
            <WeightDots weight={c.weight} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function stateOf(g: TopicGroup<Card>): string {
  const active = g.cards.filter((c) => !c.suspended);
  if (active.length === 0) return 'ausgesetzt';
  if (active.every((c) => isNew(c.fsrs))) return 'neu';
  return `etwa ${Math.round((g.recall ?? 0) * 100)} % abrufbar`;
}

/** A big deck by topic: how much there is, how well it sits, and a round through just this one. */
export function TopicList({ deckId, groups }: { deckId: string; groups: TopicGroup<Card>[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="mt-4">
      {groups.map((g) => (
        <Row
          key={g.key}
          small
          name={g.name || 'Ohne Thema'}
          value={`${g.cards.length} ${g.cards.length === 1 ? 'Karte' : 'Karten'}, ${stateOf(g)}`}
          open={open === g.key}
          onToggle={() => setOpen((o) => (o === g.key ? null : g.key))}
        >
          {g.key ? (
            <TopicRound deckId={deckId} topic={g.key} />
          ) : (
            <Link to={{ name: 'topics', deckId }} className={noticeAction}>
              Themen ordnen
            </Link>
          )}
          <CardList cards={g.cards} />
        </Row>
      ))}
    </div>
  );
}

function TopicRound({ deckId, topic }: { deckId: string; topic: string }) {
  const round = useLiveQuery(() => deckRound(deckId, new Date(), topic), [deckId, topic])?.round;
  if (!round) return null;
  return (
    <SecondaryButton className="w-full" onClick={() => navigate({ name: 'sprint', deckId, kind: 'all', topic })}>
      {roundLabel(round)}
    </SecondaryButton>
  );
}
