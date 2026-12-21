import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, discardDraft } from '../../db/repo';
import type { Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Disclosure, Header, inputClass, Notice, Page, PrimaryButton, QuietButton, SecondaryButton } from '../components/ui';
import { WEIGHT_LABEL } from '../labels';
import { navigate, type Route } from '../router';

const BATCH = 10;
const INTRO_KEY = 'engram.reviewIntroSeen';

/** The how-to line is for the first two batches only – after that it is noise. */
function introWanted(): boolean {
  try {
    return Number(localStorage.getItem(INTRO_KEY) ?? 0) < 2;
  } catch {
    return false;
  }
}
function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_KEY, String(Number(localStorage.getItem(INTRO_KEY) ?? 0) + 1));
  } catch {
    /* private mode */
  }
}

export function Review({ route }: { route: Route }) {
  const drafts = useLiveQuery(() => db.drafts.orderBy('importedAt').toArray());
  const decks = useLiveQuery(() => db.decks.toArray());
  const [batch, setBatch] = useState<string[] | null>(null);
  const [done, setDone] = useState(0);
  const [intro] = useState(introWanted);
  useEffect(() => {
    if (intro && batch) markIntroSeen();
  }, [intro, batch]);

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
      showIntro={intro && position === 1}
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
              <SecondaryButton key={w} big className="!px-2 leading-tight" onClick={() => void decide(w)}>
                {WEIGHT_LABEL[w]}
              </SecondaryButton>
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
          <Notice>Passt die Karte? Dann unten wählen, wie wichtig sie ist. Wichtige Karten kommen öfter dran.</Notice>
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

      <div className="mt-6">
        <Disclosure open={noteOpen} onToggle={() => setNoteOpen((o) => !o)}>
          Eigene Notiz
        </Disclosure>
        {noteOpen && (
          <div className="fade-in mt-2">
            <textarea
              id="own-note"
              ref={noteRef}
              autoFocus
              rows={2}
              aria-label="Eigene Notiz"
              className={inputClass}
              placeholder="In eigenen Worten oder ein Beispiel aus deinem Leben"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <p className="mt-1 text-xs text-faint">Erscheint beim Lernen unter „Erklärung“.</p>
          </div>
        )}
      </div>
    </Page>
  );
}
