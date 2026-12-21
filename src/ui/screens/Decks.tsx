import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { createDeck } from '../../db/repo';
import type { DeckKind } from '../../core/types';
import { navigate, type Route } from '../router';
import { Chip, Field, Header, inputClass, Link, Page, PrimaryButton, QuietButton } from '../components/ui';

export const KIND_LABEL: Record<DeckKind, string> = { theorie: 'Theorie', mint: 'Mathe / Informatik' };

export function Decks({ route }: { route: Route }) {
  const decks = useLiveQuery(async () => {
    const [ds, cards] = await Promise.all([db.decks.orderBy('name').toArray(), db.cards.toArray()]);
    return ds.map((d) => ({ deck: d, count: cards.filter((c) => c.deckId === d.id && !c.suspended).length }));
  });
  const [adding, setAdding] = useState(false);

  return (
    <Page
      route={route}
      footer={
        !adding && (
          <PrimaryButton className="w-full" onClick={() => setAdding(true)}>
            Neues Fach
          </PrimaryButton>
        )
      }
    >
      <Header title="Fächer" />
      {adding && <NewDeckForm onDone={() => setAdding(false)} />}
      {decks && decks.length === 0 && !adding && (
        <p className="mt-8 text-muted">Noch keine Fächer. Leg das erste an – z. B. „Kognitionspsychologie“.</p>
      )}
      <ul className="mt-4 divide-y divide-line">
        {decks?.map(({ deck, count }) => (
          <li key={deck.id}>
            <Link to={{ name: 'deck', id: deck.id }} className="flex min-h-16 items-center justify-between gap-4 py-3">
              <span>
                <span className="block font-read text-lg">{deck.name}</span>
                <span className="block text-sm text-faint">{KIND_LABEL[deck.kind]}</span>
              </span>
              <span className="text-sm text-muted">
                {count} {count === 1 ? 'Karte' : 'Karten'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}

export function NewDeckForm({ onDone, onCreated }: { onDone: () => void; onCreated?: (id: string) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DeckKind>('theorie');
  const submit = async () => {
    if (!name.trim()) return;
    const deck = await createDeck(name, kind);
    onDone();
    if (onCreated) onCreated(deck.id);
    else navigate({ name: 'deck', id: deck.id });
  };
  return (
    <form
      className="fade-in mt-4 space-y-4 rounded-3xl bg-surface p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field label="Name des Fachs">
        <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Lineare Algebra" />
      </Field>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Art des Fachs">
        {(Object.keys(KIND_LABEL) as DeckKind[]).map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {KIND_LABEL[k]}
          </Chip>
        ))}
      </div>
      <div className="flex gap-2">
        <PrimaryButton type="submit" className="flex-1" disabled={!name.trim()}>
          Anlegen
        </PrimaryButton>
        <QuietButton onClick={onDone}>Abbrechen</QuietButton>
      </div>
    </form>
  );
}
