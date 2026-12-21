import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, discardDraft } from '../../db/repo';
import type { Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Header, inputClass, Notice, Page, PrimaryButton, QuietButton } from '../components/ui';
import { WEIGHT_HINT, WEIGHT_LABEL } from '../labels';
import { navigate, type Route } from '../router';

const BATCH = 10;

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
        <Header title="Karten prüfen" />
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
        <Header title="Karten prüfen" />
        <div className="pt-10">
          <p className="font-read text-2xl">{done} Karten geprüft.</p>
          <p className="mt-2 text-muted">
            {left > 0 ? `Noch ${left} im Stapel – gern jetzt oder später.` : 'Alles durchgesehen. Die übernommenen Karten sind jetzt in deinem Lernstapel.'}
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
      label={`Karte ${position} von ${batch?.length ?? 0}${drafts.length > (batch?.length ?? 0) ? ` (insgesamt ${drafts.length} offen)` : ''}`}
      showIntro={position === 1}
      onDecided={() => setDone((n) => n + 1)}
    />
  );
}

function DraftView({
  route,
  draft,
  deckName,
  label,
  showIntro,
  onDecided,
}: {
  route: Route;
  draft: DraftCard;
  deckName: string;
  label: string;
  showIntro: boolean;
  onDecided: () => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (noteOpen) window.setTimeout(() => noteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }, [noteOpen]);

  const decide = async (w: Weight | 'discard') => {
    if (w === 'discard') await discardDraft(draft.id);
    else await acceptDraft(draft, w, note.trim() || undefined);
    onDecided();
  };

  return (
    <Page
      route={route}
      nav={false}
      footer={
        <div>
          <p className="text-center text-sm font-medium text-ink">Übernehmen – wie wichtig für deinen Test?</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {([1, 2, 3] as Weight[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => void decide(w)}
                className="min-h-14 rounded-2xl border border-line bg-surface px-2 text-base font-medium leading-tight text-ink transition-transform duration-150 ease-out active:scale-[0.98]"
              >
                {WEIGHT_LABEL[w]}
              </button>
            ))}
          </div>
          <QuietButton className="mt-1 w-full" onClick={() => void decide('discard')}>
            Nicht übernehmen
          </QuietButton>
        </div>
      }
    >
      <Header title="Karten prüfen" back={{ name: 'home' }} />
      <p className="text-sm text-faint">
        {deckName} · {label}
      </p>

      {showIntro && (
        <div className="mt-4">
          <Notice>
            Lies die Karte. Passt sie, tippst du unten an, wie wichtig sie für deinen Test ist – dann landet sie in
            deinem Lernstapel. Ist sie falsch, doppelt oder unnötig: „Nicht übernehmen“.
          </Notice>
        </div>
      )}

      <div className="fade-in mt-6 space-y-6">
        {draft.topic && <p className="text-xs uppercase tracking-wider text-faint">{draft.topic}</p>}
        <CardPrompt card={draft} successes={0} />
        <div className="border-t border-line pt-6">
          <CardAnswer card={draft} successes={0} />
        </div>
        {draft.source && (
          <p className="text-sm text-faint">
            Quelle: {draft.source.doc}
            {draft.source.page ? `, S. ${draft.source.page}` : ''}
          </p>
        )}
      </div>

      <div className="mt-8">
        {!noteOpen ? (
          <QuietButton className="-ml-6" onClick={() => setNoteOpen(true)}>
            + Eigene Notiz hinzufügen (optional)
          </QuietButton>
        ) : (
          <div className="fade-in">
            <label htmlFor="own-note" className="text-sm font-medium text-muted">
              Eigene Notiz (optional)
            </label>
            <p className="mt-1 text-sm text-faint">
              Erklär es dir in einem Satz selbst oder nenn ein Beispiel aus deinem Leben – so bleibt es besser hängen. Du
              siehst die Notiz beim Lernen unter „Erklärung“.
            </p>
            <textarea
              id="own-note"
              ref={noteRef}
              autoFocus
              rows={2}
              className={`${inputClass} mt-3`}
              placeholder="z. B. Wie bei der Wohnungssuche: die erste passable nehmen statt ewig vergleichen."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        )}
        <p className="mt-6 text-xs text-faint">{WEIGHT_HINT}</p>
      </div>
    </Page>
  );
}
