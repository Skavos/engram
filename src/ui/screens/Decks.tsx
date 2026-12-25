import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { createDeck } from '../../db/repo';
import type { DeckKind } from '../../core/types';
import { calendarDaysBetween, dayKey, examMoment } from '../../core/time';
import { navigate, type Route } from '../router';
import { toneOf } from '../../core/tones';
import { CardBox } from '../components/CardBox';
import { AddButton, Chip, Field, Header, inputClass, Link, Page, PrimaryButton, QuietButton } from '../components/ui';

export const KIND_LABEL: Record<DeckKind, string> = { theorie: 'Theorie', mint: 'Mathe / Informatik' };

export function Decks({ route }: { route: Route }) {
  const decks = useLiveQuery(async () => {
    const [ds, cards] = await Promise.all([db.decks.orderBy('name').toArray(), db.cards.toArray()]);
    return ds.map((d) => ({ deck: d, count: cards.filter((c) => c.deckId === d.id && !c.suspended).length }));
  });
  const [adding, setAdding] = useState(false);
  // Something new is dashed (§5); only without any deck it is what this screen is for.
  const NewButton = decks?.length === 0 ? PrimaryButton : AddButton;

  return (
    <Page
      route={route}
      fill
      footer={
        !adding &&
        decks && (
          <NewButton className="w-full" onClick={() => setAdding(true)}>
            Neues Fach
          </NewButton>
        )
      }
    >
      <Header title="Fächer" />
      {adding && <NewDeckForm onDone={() => setAdding(false)} />}
      {decks && decks.length === 0 && !adding && (
        <p className="mt-8 text-muted">Noch keine Fächer.</p>
      )}
      <div className="min-h-6 flex-1" />
      {decks && decks.length > 0 && (
        <nav className="-mx-6" aria-label="Fächer">
          <CardBox
            dividers={decks.map(({ deck, count }) => ({
              key: deck.id,
              tone: toneOf(deck),
              name: deck.name,
              info: `${count} ${count === 1 ? 'Karte' : 'Karten'}${deck.examDate ? `, Klausur ${formatExam(deck.examDate)}` : ''}`,
              head: (content, cls) => (
                <Link to={{ name: 'deck', id: deck.id }} className={cls}>
                  {content}
                </Link>
              ),
            }))}
          />
        </nav>
      )}
    </Page>
  );
}

export function NewDeckForm({ onDone, onCreated }: { onDone: () => void; onCreated?: (id: string) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DeckKind>('theorie');
  const [exam, setExam] = useState('');
  const submit = async () => {
    if (!name.trim()) return;
    const deck = await createDeck(name, kind, exam || undefined);
    onDone();
    if (onCreated) onCreated(deck.id);
    else navigate({ name: 'deck', id: deck.id });
  };
  return (
    <form
      className="fade-in mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field label="Name">
        <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Lineare Algebra" />
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Art des Fachs">
        {(Object.keys(KIND_LABEL) as DeckKind[]).map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </Chip>
        ))}
      </div>
      <Field label="Klausur, falls schon bekannt">
        <input type="date" className={inputClass} value={exam} min={dayKey(new Date())} onChange={(e) => setExam(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="submit" className="min-w-fit flex-1" disabled={!name.trim()}>
          Anlegen
        </PrimaryButton>
        <QuietButton onClick={onDone}>Abbrechen</QuietButton>
      </div>
    </form>
  );
}

const examFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });

export function formatExam(iso: string, withDays = true, now = new Date()): string {
  const m = examMoment(iso);
  if (!m) return iso;
  const days = calendarDaysBetween(now, m);
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  if (days < 0) return `war am ${examFmt.format(m)}`;
  return withDays ? `${examFmt.format(m)} (in ${days} Tagen)` : examFmt.format(m);
}
