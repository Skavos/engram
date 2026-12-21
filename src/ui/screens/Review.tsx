import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, discardDraft, updateDraft } from '../../db/repo';
import type { Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Disclosure, Field, Header, inputClass, Menu, Page, PrimaryButton, QuietButton, SecondaryButton } from '../components/ui';
import { WEIGHT_LABEL } from '../labels';
import { navigate, type Route } from '../router';
import { setFreshCards } from '../sessionStore';
import { estimateMinutes, DEFAULT_CARDS_PER_MINUTE } from '../../core/goal';
import type { Card } from '../../core/types';

const BATCH = 10;
export function Review({ route }: { route: Route }) {
  const drafts = useLiveQuery(() => db.drafts.orderBy('importedAt').toArray());
  const decks = useLiveQuery(() => db.decks.toArray());
  const [batch, setBatch] = useState<string[] | null>(null);
  const [done, setDone] = useState(0);
  const [accepted, setAccepted] = useState<Card[]>([]);

  const startBatch = (list: DraftCard[]) => {
    setBatch(list.slice(0, BATCH).map((d) => d.id));
    setDone(0);
    setAccepted([]);
  };

  useEffect(() => {
    if (drafts && batch === null && drafts.length > 0) startBatch(drafts);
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
    // Learn what was just accepted while it is fresh – one deck at a time (the biggest share).
    const byDeck = new Map<string, Card[]>();
    for (const c of accepted) byDeck.set(c.deckId, [...(byDeck.get(c.deckId) ?? []), c]);
    const learn = [...byDeck.values()].sort((a, b) => b.length - a.length)[0] ?? [];
    const learnNow = () => {
      setFreshCards(learn.map((c) => c.id));
      navigate({ name: 'sprint', deckId: learn[0]!.deckId, kind: 'fresh' });
    };
    const next = () => startBatch(drafts);
    return (
      <Page
        route={route}
        nav={false}
        footer={
          <div className="space-y-2">
            {learn.length > 0 ? (
              <PrimaryButton big className="w-full" onClick={learnNow}>
                Jetzt lernen (≈ {estimateMinutes(learn.length * 2, DEFAULT_CARDS_PER_MINUTE)} Min.)
              </PrimaryButton>
            ) : left > 0 ? (
              <PrimaryButton big className="w-full" onClick={next}>
                Nächste {Math.min(BATCH, left)} prüfen
              </PrimaryButton>
            ) : null}
            {learn.length > 0 && left > 0 && (
              <SecondaryButton className="w-full" onClick={next}>
                Erst die nächsten {Math.min(BATCH, left)} prüfen
              </SecondaryButton>
            )}
            <QuietButton className="w-full" onClick={() => navigate({ name: 'home' })}>
              Später
            </QuietButton>
          </div>
        }
      >
        <div className="pt-16">
          <p className="font-read text-3xl">
            {accepted.length === 0
              ? 'Nichts übernommen.'
              : `${accepted.length} ${accepted.length === 1 ? 'Karte' : 'Karten'} übernommen.`}
          </p>
          <p className="mt-2 text-muted">
            {learn.length > 0
              ? 'Am besten gleich einmal lernen, solange sie frisch sind.'
              : left > 0
                ? `Noch ${left} im Stapel.`
                : 'Alles durchgesehen.'}
          </p>
        </div>
      </Page>
    );
  }

  const position = (batch?.length ?? 0) - (batch?.filter((id) => drafts.some((d) => d.id === id)).length ?? 0) + 1;

  return (
    <DraftView
      key={current.id}
      route={route}
      draft={current}
      position={position}
      total={batch?.length ?? 0}
      onDecided={(card) => {
        setDone((n) => n + 1);
        if (card) setAccepted((a) => [...a, card]);
      }}
    />
  );
}

function DraftView({
  route,
  draft,
  position,
  total,
  onDecided,
}: {
  route: Route;
  draft: DraftCard;
  position: number;
  total: number;
  onDecided: (accepted?: Card) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (noteOpen) window.setTimeout(() => noteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }, [noteOpen]);

  const decide = async (w: Weight | 'discard') => {
    if (w === 'discard') {
      await discardDraft(draft.id);
      onDecided();
    } else onDecided(await acceptDraft(draft, w, note.trim() || undefined));
  };

  return (
    <Page
      route={route}
      nav={false}
      footer={
        editing ? (
          <PrimaryButton big className="w-full" onClick={() => setEditing(false)}>
            Fertig
          </PrimaryButton>
        ) : (
          <div>
            <p className="text-center text-sm text-muted">Übernehmen – wie wichtig?</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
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
        )
      }
    >
      <div className="fixed inset-x-0 top-0 z-10 h-0.5" aria-hidden="true">
        <div
          className="h-full bg-[var(--progress)] transition-[width] duration-200 ease-out"
          style={{ width: `${Math.round(((position - 1) / Math.max(1, total)) * 100)}%` }}
        />
      </div>
      {/* No back arrow: leaving is rare here (⋯ or the phone's back gesture) – it was hit by mistake. */}
      <Header
        title="Karten prüfen"
        menu={
          <>
            <span className="text-sm tabular-nums text-faint" aria-label={`Karte ${position} von ${total}`}>
              {position}/{total}
            </span>
            {!editing && (
              <Menu
                items={[
                  { label: 'Karte bearbeiten', onSelect: () => setEditing(true) },
                  { label: 'Prüfen beenden', onSelect: () => navigate({ name: 'home' }) },
                ]}
              />
            )}
          </>
        }
      />

      {editing ? (
        <DraftEditor draft={draft} />
      ) : (
        <div className="fade-in mt-6 space-y-6">
          <CardPrompt card={draft} successes={0} />
          <div className="border-t border-line pt-6">
            <CardAnswer card={draft} successes={0} />
            {draft.source && (
              <p className="mt-4 text-sm text-faint">
                {draft.source.doc}
                {draft.source.page ? `, S. ${draft.source.page}` : ''}
              </p>
            )}
          </div>
          <div>
            <Disclosure open={noteOpen} onToggle={() => setNoteOpen((o) => !o)}>
              Eigene Notiz
            </Disclosure>
            {noteOpen && (
              <div className="fade-in mt-2">
                <textarea
                  ref={noteRef}
                  autoFocus
                  rows={2}
                  aria-label="Eigene Notiz"
                  className={inputClass}
                  placeholder="In eigenen Worten oder ein Beispiel"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

/** Small fixes instead of discarding a nearly-right card. Saves as you type. */
function DraftEditor({ draft }: { draft: DraftCard }) {
  const [front, setFront] = useState(draft.front);
  const [back, setBack] = useState(draft.back);
  const [steps, setSteps] = useState((draft.steps ?? []).join('\n'));
  const save = (patch: Parameters<typeof updateDraft>[1]) => void updateDraft(draft.id, patch);
  return (
    <div className="fade-in mt-6 space-y-5">
      <Field label="Frage">
        <textarea
          rows={3}
          className={inputClass}
          value={front}
          onChange={(e) => {
            setFront(e.target.value);
            if (e.target.value.trim()) save({ front: e.target.value });
          }}
        />
      </Field>
      {draft.cardType === 'steps' && (
        <Field label="Lösungsweg" hint="Ein Schritt pro Zeile">
          <textarea
            rows={5}
            className={inputClass}
            value={steps}
            onChange={(e) => {
              setSteps(e.target.value);
              const lines = e.target.value.split('\n').filter((l) => l.trim());
              if (lines.length >= 2) save({ steps: lines });
            }}
          />
        </Field>
      )}
      <Field label={draft.cardType === 'steps' ? 'Kernidee' : 'Antwort'}>
        <textarea
          rows={4}
          className={inputClass}
          value={back}
          onChange={(e) => {
            setBack(e.target.value);
            if (e.target.value.trim()) save({ back: e.target.value });
          }}
        />
      </Field>
    </div>
  );
}
