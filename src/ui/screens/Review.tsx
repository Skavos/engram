import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, discardDraft } from '../../db/repo';
import type { Weight } from '../../core/types';
import { Markdown } from '../components/Markdown';
import { Chip, Header, inputClass, Page, PrimaryButton, QuietButton } from '../components/ui';
import { navigate, type Route } from '../router';

const BATCH = 10;
type OwnMode = 'worte' | 'beispiel' | null;

export function Review({ route }: { route: Route }) {
  const drafts = useLiveQuery(() => db.drafts.orderBy('importedAt').toArray());
  const decks = useLiveQuery(() => db.decks.toArray());
  const [batch, setBatch] = useState<string[] | null>(null);
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (drafts && batch === null && drafts.length > 0) {
      setBatch(drafts.slice(0, BATCH).map((d) => d.id));
      setDone(0);
    }
  }, [drafts, batch]);

  if (!drafts || !decks) return <Page route={route}>{null}</Page>;

  if (drafts.length === 0 && (batch === null || done === 0)) {
    return (
      <Page route={route}>
        <Header title="Prüfen" />
        <p className="mt-8 text-muted">Gerade wartet nichts aufs Prüfen.</p>
        <PrimaryButton className="mt-6 w-full" onClick={() => navigate({ name: 'import' })}>
          Karten importieren
        </PrimaryButton>
      </Page>
    );
  }

  if (batch === null) return <Page route={route}>{null}</Page>;
  const current = batch ? drafts.find((d) => batch.includes(d.id)) : undefined;

  if (!current) {
    const left = drafts.length;
    return (
      <Page route={route}>
        <Header title="Prüfen" />
        <div className="pt-10">
          <p className="font-read text-2xl">{done} Karten geprüft.</p>
          <p className="mt-2 text-muted">
            {left > 0 ? `Noch ${left} im Stapel – gern jetzt oder später.` : 'Alles durchgesehen. Die Karten sind jetzt im Lernpool.'}
          </p>
        </div>
        <div className="mt-10 space-y-2">
          {left > 0 && (
            <PrimaryButton
              className="w-full"
              onClick={() => {
                setBatch(drafts.slice(0, BATCH).map((d) => d.id));
                setDone(0);
              }}
            >
              Nächste {Math.min(BATCH, left)}
            </PrimaryButton>
          )}
          <QuietButton className="w-full" onClick={() => navigate({ name: 'home' })}>
            {left > 0 ? 'Später weiter' : 'Zur Startseite'}
          </QuietButton>
        </div>
      </Page>
    );
  }

  const deckName = decks.find((d) => d.id === current.deckId)?.name ?? '';
  const position = (batch?.length ?? 0) - (batch?.filter((id) => drafts.some((d) => d.id === id)).length ?? 0) + 1;

  return (
    <DraftView
      key={current.id}
      route={route}
      draft={current}
      deckName={deckName}
      label={`Karte ${position} von ${batch?.length ?? 0}${drafts.length > (batch?.length ?? 0) ? ` · ${drafts.length} offen` : ''}`}
      onDecided={() => setDone((n) => n + 1)}
    />
  );
}

function DraftView({
  route,
  draft,
  deckName,
  label,
  onDecided,
}: {
  route: Route;
  draft: DraftCard;
  deckName: string;
  label: string;
  onDecided: () => void;
}) {
  const [mode, setMode] = useState<OwnMode>(null);
  const [own, setOwn] = useState('');

  const decide = async (w: Weight | 'discard') => {
    if (w === 'discard') await discardDraft(draft.id);
    else {
      const text = own.trim();
      const explanation = text ? (mode === 'beispiel' ? `*Eigenes Beispiel:* ${text}` : text) : undefined;
      await acceptDraft(draft, w, explanation);
    }
    onDecided();
  };

  return (
    <Page
      route={route}
      nav={false}
      footer={
        <div className="grid grid-cols-4 gap-2">
          {([1, 2, 3] as Weight[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => void decide(w)}
              className="min-h-14 rounded-2xl border border-line bg-surface text-base font-medium text-ink transition-transform duration-150 ease-out active:scale-[0.98]"
            >
              {w}×
            </button>
          ))}
          <button
            type="button"
            onClick={() => void decide('discard')}
            className="min-h-14 rounded-2xl text-sm text-muted transition-transform duration-150 ease-out active:scale-[0.98]"
          >
            Verwerfen
          </button>
        </div>
      }
    >
      <Header title="Prüfen" back={{ name: 'home' }} />
      <p className="text-sm text-faint">
        {label} · {deckName}
        {draft.topic ? ` · ${draft.topic}` : ''}
      </p>

      <div className="fade-in mt-6 space-y-6">
        <Markdown text={draft.front} />
        <div className="border-t border-line pt-6">
          <Markdown text={draft.back} />
        </div>
        {draft.source && (
          <p className="text-sm text-faint">
            Quelle: {draft.source.doc}
            {draft.source.page ? `, S. ${draft.source.page}` : ''}
          </p>
        )}
      </div>

      <div className="mt-8">
        <p className="text-sm text-muted">Optional ein eigener Satz:</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip active={mode === 'worte'} onClick={() => setMode(mode === 'worte' ? null : 'worte')}>
            In eigenen Worten
          </Chip>
          <Chip active={mode === 'beispiel'} onClick={() => setMode(mode === 'beispiel' ? null : 'beispiel')}>
            Eigenes Beispiel
          </Chip>
        </div>
        {mode && (
          <textarea
            autoFocus
            rows={2}
            className={`${inputClass} fade-in mt-3`}
            placeholder={mode === 'worte' ? 'So würde ich es erklären …' : 'Ein Beispiel aus meinem Alltag …'}
            value={own}
            onChange={(e) => setOwn(e.target.value)}
          />
        )}
        <p className="mt-4 text-xs text-faint">Gewicht wählen: 1× normal · 2× wichtig · 3× zentral für die Klausur.</p>
      </div>
    </Page>
  );
}
