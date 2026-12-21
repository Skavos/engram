import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteDeck, updateDeck } from '../../db/repo';
import { plainPreview } from '../markdown';
import { navigate, type Route } from '../router';
import { Chip, Field, Header, inputClass, Link, Menu, Page, PrimaryButton, QuietButton } from '../components/ui';
import { WeightDots } from '../components/WeightDots';
import { formatExam } from './Decks';
import { dayKey } from '../../core/time';
import { isLeech } from '../../core/leech';
import { isNew } from '../../core/scheduler';

export function DeckDetail({ route, id }: { route: Route; id: string }) {
  const deck = useLiveQuery(() => db.decks.get(id), [id]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(id).sortBy('createdAt'), [id]);
  const [renaming, setRenaming] = useState(false);
  const [examEdit, setExamEdit] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  const [onlySlipping, setOnlySlipping] = useState(false);

  if (deck === undefined) return <Page route={route}>{null}</Page>;
  if (deck === null) return null;

  const slipping = (cards ?? []).filter(isLeech).length;
  const newCount = (cards ?? []).filter((c) => !c.suspended && isNew(c.fsrs)).length;
  const shown = (cards ?? []).filter(
    (c) =>
      (!onlySlipping || isLeech(c)) &&
      (!filter.trim() || `${c.front} ${c.back} ${c.topic ?? ''}`.toLowerCase().includes(filter.toLowerCase())),
  );

  return (
    <Page
      route={route}
      footer={
        <div className="flex gap-2">
          <PrimaryButton className="flex-1" onClick={() => navigate({ name: 'cardNew', deckId: id })}>
            Karte anlegen
          </PrimaryButton>
          <QuietButton onClick={() => navigate({ name: 'import', deckId: id })}>Import</QuietButton>
        </div>
      }
    >
      <Header
        title={deck.name}
        back={{ name: 'decks' }}
        menu={
          <Menu
            items={[
              {
                label: 'Umbenennen',
                onSelect: () => {
                  setName(deck.name);
                  setRenaming(true);
                },
              },
              {
                label: deck.examDate ? 'Klausurdatum ändern' : 'Klausurdatum festlegen',
                onSelect: () => setExamEdit(deck.examDate ?? ''),
              },
              ...(newCount > 0
                ? [{ label: 'Neue Karten vorab raten', onSelect: () => navigate({ name: 'pretest', deckId: id }) }]
                : []),
              {
                label: 'Fach löschen',
                onSelect: () => {
                  if (window.confirm(`„${deck.name}“ mit allen Karten und Verlauf löschen?`)) {
                    void deleteDeck(id).then(() => navigate({ name: 'decks' }, { replace: true }));
                  }
                },
              },
            ]}
          />
        }
      />
      <p className="text-sm text-faint">
        {cards?.length ?? 0} {cards?.length === 1 ? 'Karte' : 'Karten'}
        {newCount > 0 && ` · ${newCount} neu`}
        {deck.examDate && examEdit === null && (
          <span className="text-muted"> · Klausur {formatExam(deck.examDate)}</span>
        )}
      </p>
      {examEdit !== null && (
        <form
          className="fade-in mt-4 space-y-3 rounded-2xl border border-line bg-surface p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void updateDeck(id, { examDate: examEdit || undefined }).then(() => setExamEdit(null));
          }}
        >
          <Field label="Klausur- oder Testdatum">
            <input
              type="date"
              autoFocus
              className={inputClass}
              value={examEdit}
              min={dayKey(new Date())}
              onChange={(e) => setExamEdit(e.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <PrimaryButton type="submit" className="flex-1">
              Speichern
            </PrimaryButton>
            {deck.examDate && (
              <QuietButton onClick={() => void updateDeck(id, { examDate: undefined }).then(() => setExamEdit(null))}>
                Entfernen
              </QuietButton>
            )}
            <QuietButton onClick={() => setExamEdit(null)}>Abbrechen</QuietButton>
          </div>
        </form>
      )}

      {renaming && (
        <form
          className="fade-in mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void updateDeck(id, { name: name.trim() }).then(() => setRenaming(false));
          }}
        >
          <Field label="Neuer Name">
            <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <PrimaryButton type="submit" className="self-end">
            OK
          </PrimaryButton>
        </form>
      )}

      {(cards?.length ?? 0) > 8 && (
        <input
          className={`${inputClass} mt-4`}
          placeholder="Karten durchsuchen"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Karten durchsuchen"
        />
      )}

      {(slipping > 0 || onlySlipping) && (
        <div className="mt-4">
          <Chip active={onlySlipping} onClick={() => setOnlySlipping((v) => !v)}>
            Hakt immer wieder ({slipping})
          </Chip>
        </div>
      )}

      <ul className="mt-2 divide-y divide-line">
        {shown.map((c) => (
          <li key={c.id}>
            <Link to={{ name: 'cardEdit', id: c.id }} className="flex min-h-14 items-start gap-3 py-3">
              <span className="flex-1">
                <span className={`block ${c.suspended ? 'text-faint' : ''}`}>{plainPreview(c.front, 90)}</span>
                <span className="block text-xs text-faint">
                  {[c.topic, c.suspended ? 'ausgesetzt' : isLeech(c) ? 'hakt' : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              <WeightDots weight={c.weight} />
            </Link>
          </li>
        ))}
      </ul>
      {cards && cards.length === 0 && (
        <p className="mt-8 text-muted">Noch keine Karten. Leg eine an oder importiere welche aus deinem Skript.</p>
      )}
    </Page>
  );
}
