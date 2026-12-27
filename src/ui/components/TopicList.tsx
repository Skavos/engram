import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { isNew } from '../../core/scheduler';
import { enoughTopics, tooManyTopics, topicName, type TopicGroup } from '../../core/topics';
import type { Card } from '../../core/types';
import { roundLabel } from '../labels';
import { plainPreview } from '../markdown';
import { deckRound } from '../plan';
import { navigate } from '../router';
import { setTopics } from '../../db/repo';
import { TopicInput } from './TopicInput';
import { Link, Notice, noticeAction, QuietButton, Row, SecondaryButton } from './ui';
import { WeightDots } from './WeightDots';

interface CardListProps {
  cards: Card[];
  /** Cards that keep slipping (core/leech). */
  slipping: ReadonlyMap<string, number>;
  /** Name the topic of each card. */
  topics?: boolean;
  /** Only suspended cards are listed: says which live on as parts (core/siblings) instead. */
  split?: ReadonlySet<string>;
}

export function CardList({ cards, slipping, topics, split }: CardListProps) {
  const stateOf = (c: Card) => (split ? split.has(c.id) && 'aufgeteilt' : c.suspended ? 'ausgesetzt' : slipping.has(c.id) && 'oft vergessen');
  return (
    <ul className="mt-2 divide-y divide-line">
      {cards.map((c) => (
        <li key={c.id}>
          <Link to={{ name: 'cardEdit', id: c.id }} className="flex min-h-14 items-start gap-3 py-3">
            <span className="flex-1">
              <span className={`block ${c.suspended ? 'text-muted' : ''}`}>{plainPreview(c.front, 90)}</span>
              <span className="block text-sm text-muted">
                {[topics && c.topic && topicName(c.topic), stateOf(c)].filter(Boolean).join(', ')}
              </span>
            </span>
            <WeightDots weight={c.weight} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Counts what a round would ask, as the line below the deck's name does. */
function summaryOf(g: TopicGroup<Card>): string {
  const active = g.cards.filter((c) => !c.suspended);
  if (active.length === 0) return `${g.cards.length} ausgesetzt`;
  const count = `${active.length} ${active.length === 1 ? 'Karte' : 'Karten'}`;
  if (active.every((c) => isNew(c.fsrs))) return `${count}, noch nicht gelernt`;
  return `${count}, etwa ${Math.round((g.recall ?? 0) * 100)}\u00a0%`;
}

const activeFirst = (cards: Card[]) => [...cards].sort((a, b) => Number(a.suspended) - Number(b.suspended));

/**
 * A big deck by topic: how much there is, how well it sits, and a round through just this one. The
 * numbers are for the day the curves end: today nearly every topic stands at 90 %, because that is
 * when cards come up again, so it would not show which one is weak.
 */
export function TopicList({ deckId, groups, slipping, caption }: { deckId: string; groups: TopicGroup<Card>[]; slipping: ReadonlyMap<string, number>; /** What the percentages say, in the words of the end screen. */ caption: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const named = groups.filter((g) => g.key).length;
  return (
    <div className="mt-4">
      {tooManyTopics(groups) && (
        <Notice
          action={
            <Link to={{ name: 'topics', deckId }} className={noticeAction}>
              Themen aufräumen
            </Link>
          }
        >
          {named} Themen, etwa {enoughTopics(groups.reduce((n, g) => n + g.cards.length, 0))} reichen.
        </Notice>
      )}
      {groups.some((g) => g.cards.some((c) => !c.suspended && !isNew(c.fsrs))) && (
        <p className="mb-2 mt-6 text-sm text-muted">{caption}</p>
      )}
      {groups.map((g) => (
        <Row
          key={g.key}
          small
          stacked
          name={g.name || 'Ohne Thema'}
          value={summaryOf(g)}
          open={open === g.key}
          onToggle={() => setOpen((o) => (o === g.key ? null : g.key))}
        >
          {g.key ? (
            <>
              <TopicRound deckId={deckId} topic={g.key} />
              <Rename deckId={deckId} group={g} />
            </>
          ) : (
            <Link to={{ name: 'topics', deckId }} className={noticeAction}>
              Themen aufräumen
            </Link>
          )}
          <CardList slipping={slipping} cards={activeFirst(g.cards)} />
        </Row>
      ))}
    </div>
  );
}

/** Another name for the topic; the name of an existing one puts the two together. */
function Rename({ deckId, group }: { deckId: string; group: TopicGroup<Card> }) {
  const [name, setName] = useState<string | null>(null);
  if (name === null) {
    return (
      <button type="button" className={noticeAction} onClick={() => setName(group.name)}>
        Thema umbenennen
      </button>
    );
  }
  const save = () => void setTopics([{ name, ids: group.cards.map((c) => c.id) }]).then(() => setName(null));
  return (
    <div className="fade-in mt-4">
      <TopicInput deckId={deckId} value={name} onChange={setName} />
      <div className="mt-3 flex gap-2">
        <SecondaryButton className="flex-1" disabled={!name.trim()} onClick={save}>
          Speichern
        </SecondaryButton>
        <QuietButton onClick={() => setName(null)}>Abbrechen</QuietButton>
      </div>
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
