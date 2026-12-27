import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteDeck, deleteDoubles, slippingOf, updateDeck } from '../../db/repo';
import { pruneMedia } from '../../db/media';
import { navigate, type Route } from '../router';
import { Chip, Field, Header, inputClass, Link, Menu, Notice, noticeAction, Page, PrimaryButton, SecondaryButton, Slab } from '../components/ui';
import { TONE_LABEL, toneOf, TONES } from '../../core/tones';
import { CurveAxis, Curves } from '../components/Curves';
import { deckHorizon, deckMetric, deckOutlook, deckRound } from '../plan';
import { useReturns } from '../returns';
import { roundLabel, startLabel } from '../labels';
import { CardList, TopicList } from '../components/TopicList';
import { topicGroups } from '../../core/topics';
import { ExamRow } from '../components/ExamRow';
import { surplusCards } from '../../core/duplicates';
import { splitUp } from '../../core/siblings';

/** So few cards are seen at a glance. */
const FEW = 8;

/** Longer than this, a round is easier to begin knowing that it can be interrupted. */
const LONG_MIN = 15;

type View = 'slipping' | 'suspended' | null;

const NONE: ReadonlyMap<string, number> = new Map();

export function DeckDetail({ route, id }: { route: Route; id: string }) {
  const deck = useLiveQuery(() => db.decks.get(id), [id]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(id).sortBy('createdAt'), [id]);
  const returns = useReturns();
  const today = useLiveQuery(() => deckRound(id), [id, returns]);
  const round = today?.round;
  const toCheck = useLiveQuery(() => db.drafts.where('deckId').equals(id).count(), [id]) ?? 0;
  const slips = useLiveQuery(async () => slippingOf(await db.cards.where('deckId').equals(id).toArray()), [id]) ?? NONE;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  // Kept with this step of the history: coming back from a card shows the same list.
  const [view, setView] = useState<View>(() => (history.state as { view?: View } | null)?.view ?? null);
  const toggle = (v: View) => {
    const next = view === v ? null : v;
    history.replaceState({ ...history.state, view: next }, '');
    setView(next);
  };

  if (deck === undefined) return <Page route={route}>{null}</Page>;
  if (deck === null) return null;

  // Same count as in the list of decks: suspended cards are not part of learning.
  const paused = (cards ?? []).filter((c) => c.suspended).length;
  const active = (cards?.length ?? 0) - paused;
  const slipping = slips.size;
  const doubles = surplusCards(cards ?? []).length;
  const split = view === 'suspended' ? splitUp(cards ?? []) : undefined;
  const matching = (cards ?? []).filter(
    (c) =>
      (view !== 'slipping' || slips.has(c.id)) &&
      (view !== 'suspended' || c.suspended) &&
      (!filter.trim() || `${c.front} ${c.back} ${c.topic ?? ''}`.toLowerCase().includes(filter.toLowerCase())),
  );

  // Old versions of split cards last.
  const shown = split ? [...matching].sort((a, b) => Number(split.has(a.id)) - Number(split.has(b.id))) : matching;

  const searching = !!view || !!filter.trim();
  const groups = topicGroups(cards ?? [], deckHorizon(deck, new Date()));
  // A long list is no overview; searching still goes through all cards.
  const byTopic = !searching && groups.length > 1 && (cards?.length ?? 0) > FEW;

  const CreateButton = cards?.length === 0 ? PrimaryButton : SecondaryButton;
  const outlook = deckOutlook(deck, cards ?? [], new Date());
  const metric = deckMetric(deck, cards ?? [], new Date());

  return (
    <Page
      route={route}
      tone={toneOf(deck)}
      footer={
        // Filled only while there is nothing to learn yet.
        <CreateButton className="w-full" onClick={() => navigate({ name: 'create', deckId: id })}>
          Karten erstellen
        </CreateButton>
      }
    >
      <Slab>
      <Header
        title={deck.name}
        back={{ name: 'decks' }}
        menu={
          <Menu
            items={[
              {
                label: 'Name und Farbe',
                onSelect: () => {
                  setName(deck.name);
                  setRenaming(true);
                },
              },
              ...(active > 0
                ? [
                    { label: 'Fehlende Karten finden', onSelect: () => navigate({ name: 'check', deckId: id }) },
                    { label: 'Woran hakt es?', onSelect: () => navigate({ name: 'why', deckId: id }) },
                    { label: 'Karten verbessern', onSelect: () => navigate({ name: 'improve', deckId: id }) },
                    { label: 'Themen aufräumen', onSelect: () => navigate({ name: 'topics', deckId: id }) },
                  ]
                : []),
              {
                label: 'Fach löschen',
                onSelect: () => {
                  if (window.confirm(`„${deck.name}“ mit allen Karten und Verlauf löschen?`)) {
                    void deleteDeck(id).then(() => (void pruneMedia(), navigate({ name: 'decks' }, { replace: true })));
                  }
                },
              },
            ]}
          />
        }
      />
      <p className="text-sm text-muted">
        {active} {active === 1 ? 'Karte' : 'Karten'}
        {paused > 0 && `, ${paused} ausgesetzt`}
      </p>
      <ExamRow key={deck.id} deck={deck} withDays={outlook.curves.length === 0} />
      {outlook.curves.length > 0 && (
        <>
          <Curves curves={outlook.curves} className="mt-5 h-24" />
          <CurveAxis end={outlook.end} />
          <p className="pb-4 text-sm text-muted">Jede Linie ist eine Karte: je höher, desto sicherer.</p>
        </>
      )}
      {toCheck > 0 && (
        <SecondaryButton className="mb-3 w-full" onClick={() => navigate({ name: 'review', deckId: id })}>
          {toCheck === 1 ? '1 Karte prüfen' : `${toCheck} Karten prüfen`}
        </SecondaryButton>
      )}
      {/* The plan picks what helps most; going through everything stays the learner's own call. */}
      {round && (
        <div className="pb-5">
          {today?.next && (
            <PrimaryButton big className="mb-4 w-full" onClick={() => navigate({ name: 'sprint', deckId: id, kind: today.next!.kind })}>
              {startLabel(today.next)}
            </PrimaryButton>
          )}
          <SecondaryButton className="w-full" onClick={() => navigate({ name: 'sprint', deckId: id, kind: 'all' })}>
            {roundLabel(round)}
          </SecondaryButton>
          {round.minutes > LONG_MIN && <p className="mt-2 text-center text-sm text-muted">Pause jederzeit möglich</p>}
        </div>
      )}
      {!!today?.resting && (
        <p className="pb-5 text-center text-sm text-muted">
          {today.resting === 1 ? '1 weitere Karte ist' : `${today.resting} weitere Karten sind`} morgen wieder dabei.
        </p>
      )}
      </Slab>

      {renaming && (
        <form
          className="fade-in mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void updateDeck(id, { name: name.trim() }).then(() => setRenaming(false));
          }}
        >
          <Field label="Name des Fachs">
            <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold text-muted">Farbe</legend>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <label key={t} data-tone={t} className="relative h-12 w-12 cursor-pointer">
                  <input
                    type="radio"
                    name="tone"
                    className="peer sr-only"
                    aria-label={TONE_LABEL[t]}
                    checked={toneOf(deck) === t}
                    onChange={() => void updateDeck(id, { tone: t })}
                  />
                  <span className="block h-full w-full rounded-xl border-4 border-paper bg-[var(--tone-swatch)] peer-checked:outline-2 peer-checked:outline-ink peer-focus-visible:outline-4" />
                </label>
              ))}
            </div>
          </fieldset>
          <PrimaryButton type="submit" className="w-full">
            Fertig
          </PrimaryButton>
        </form>
      )}

      {doubles > 0 && (
        <div className="mt-6">
          <Notice
            action={
              <button
                type="button"
                className={noticeAction}
                onClick={() => {
                  if (window.confirm('Doppelte Karten löschen? Von jeder bleibt die, die du am weitesten gelernt hast.')) void deleteDoubles(id);
                }}
              >
                Entfernen
              </button>
            }
          >
            {doubles === 1 ? '1 Karte ist doppelt.' : `${doubles} Karten sind doppelt.`}
          </Notice>
        </div>
      )}

      {(cards?.length ?? 0) > FEW && (
        <input
          className={`${inputClass} mt-6`}
          placeholder="Karten durchsuchen"
          enterKeyHint="search"
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Karten durchsuchen"
        />
      )}

      {(slipping > 0 || paused > 0 || view) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {(slipping > 0 || view === 'slipping') && (
            <Chip active={view === 'slipping'} onClick={() => toggle('slipping')}>
              Hakt immer wieder ({slipping})
            </Chip>
          )}
          {(paused > 0 || view === 'suspended') && (
            <Chip active={view === 'suspended'} onClick={() => toggle('suspended')}>
              Ausgesetzt ({paused})
            </Chip>
          )}
          {view === 'slipping' && slipping > 0 && (
            <Link to={{ name: 'improve', deckId: id, slipping: true }} className="inline-flex min-h-12 items-center text-sm text-ink underline underline-offset-4">
              Karten verbessern
            </Link>
          )}
        </div>
      )}

      {byTopic ? (
        <TopicList slipping={slips} deckId={id} groups={groups} caption={`${metric.label}, ${metric.note}`} />
      ) : (
        <>
          {!searching && (cards?.length ?? 0) > FEW && (
            <Link to={{ name: 'topics', deckId: id }} className={`${noticeAction} mt-2`}>
              Nach Themen ordnen
            </Link>
          )}
          <CardList slipping={slips} cards={shown} topics split={split} />
        </>
      )}
      {cards && cards.length === 0 && (
        <p className="mt-8 text-muted">Noch keine Karten.</p>
      )}
    </Page>
  );
}
