import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, acceptRevision, discardDraft, updateDraft } from '../../db/repo';
import type { Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Markdown } from '../components/Markdown';
import { Disclosure, Field, Header, inputClass, Menu, Page, PrimaryButton, QuietButton, SecondaryButton, TextArea } from '../components/ui';
import { WEIGHT_LABEL } from '../labels';
import { toneOf, type Tone } from '../../core/tones';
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
  /** Reworded cards: nothing new to learn, they keep their schedule. */
  const [revised, setRevised] = useState(0);
  const [improving, setImproving] = useState<string | null>(null);

  const startBatch = (list: DraftCard[]) => {
    setBatch(list.slice(0, BATCH).map((d) => d.id));
    setDone(0);
    setAccepted([]);
    setRevised(0);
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
    const taken = accepted.length + revised;
    return (
      <Page
        route={route}
        nav={false}
        footer={
          <div className="space-y-2">
            {learn.length > 0 ? (
              <PrimaryButton big className="w-full" onClick={learnNow}>
                Jetzt lernen (etwa {estimateMinutes(learn.length * 2, DEFAULT_CARDS_PER_MINUTE)} Min.)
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
            {learn.length === 0 && left === 0 ? (
              <>
                <PrimaryButton big className="w-full" onClick={() => navigate({ name: 'home' })}>
                  Fertig
                </PrimaryButton>
                {improving && (
                  <QuietButton className="w-full" onClick={() => navigate({ name: 'improve', deckId: improving })}>
                    Weitere Karten verbessern
                  </QuietButton>
                )}
              </>
            ) : (
              <QuietButton className="w-full" onClick={() => navigate({ name: 'home' })}>
                Später
              </QuietButton>
            )}
          </div>
        }
      >
        <div className="pt-16">
          <p className="headline">
            {taken === 0 ? 'Nichts übernommen.' : `${taken} ${taken === 1 ? 'Karte' : 'Karten'} übernommen.`}
          </p>
          <p className="mt-2 text-muted">
            {learn.length > 0
              ? revised > 0
                ? 'Die neuen am besten gleich einmal lernen.'
                : 'Am besten gleich einmal lernen, solange alles frisch ist.'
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
      tone={toneOf(decks.find((d) => d.id === current.deckId) ?? {})}
      position={position}
      total={batch?.length ?? 0}
      onDecided={(card) => {
        setDone((n) => n + 1);
        if (current.revises) setImproving(current.deckId);
        if (card && current.revises && !current.split) setRevised((n) => n + 1);
        else if (card) setAccepted((a) => [...a, card]);
      }}
    />
  );
}

function DraftView({
  route,
  draft,
  tone,
  position,
  total,
  onDecided,
}: {
  route: Route;
  draft: DraftCard;
  tone: Tone;
  position: number;
  total: number;
  onDecided: (accepted?: Card) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  // undefined while loading, null: there is no old card (any more) – then this is simply a new one.
  const found = useLiveQuery(async () => (draft.revises ? ((await db.cards.get(draft.revises)) ?? null) : null), [draft.revises]);
  const old = draft.revises ? found : null;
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

  const takeRevision = async () => onDecided(await acceptRevision(draft));

  return (
    <Page
      route={route}
      tone={tone}
      nav={false}
      footer={
        editing ? (
          <PrimaryButton big className="w-full" onClick={() => setEditing(false)}>
            Fertig
          </PrimaryButton>
        ) : old === undefined ? null : old ? (
          <div>
            <PrimaryButton big className="w-full" onClick={() => void takeRevision()}>
              Übernehmen
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => void decide('discard')}>
              {draft.split ? 'Nicht übernehmen' : 'Alte behalten'}
            </QuietButton>
          </div>
        ) : (
          <div>
            <p className="text-center text-sm text-muted">Wie wichtig für den Test?</p>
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
      {/* No back arrow: leaving is rare here (⋯ or the phone's back gesture) – it was hit by mistake. */}
      <Header
        title="Karten prüfen"
        menu={
          <>
            <span className="text-sm tabular-nums text-muted" aria-label={`Karte ${position} von ${total}`}>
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
          {draft.why && <p className="text-sm text-muted">Grund: {draft.why}</p>}
          <CardPrompt card={draft} successes={0} />
          <div className="border-t border-line pt-6">
            <CardAnswer card={draft} successes={0} />
            {draft.source && (
              <p className="mt-4 text-sm text-muted">
                {draft.source.doc}
                {draft.source.page ? `, S. ${draft.source.page}` : ''}
              </p>
            )}
          </div>
          {old ? (
            <Before draft={draft} old={old} />
          ) : (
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
          )}
        </div>
      )}
    </Page>
  );
}

/** What the card says today – only the sides that would change, or all of it when it is split. */
function Before({ draft, old }: { draft: DraftCard; old: Card }) {
  const steps = (c: { steps?: string[] }) => (c.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join('\n');
  const sides = [
    { label: 'Bisherige Frage', text: old.front, changed: old.front !== draft.front },
    { label: 'Bisheriger Lösungsweg', text: steps(old), changed: steps(old) !== steps(draft) },
    { label: 'Bisherige Antwort', text: old.back, changed: old.back !== draft.back },
  ].filter((s) => s.text && (draft.split || s.changed));
  return (
    <section className="space-y-4 rounded-2xl bg-sunk px-4 py-4 text-muted">
      {draft.split && <p className="text-sm">Ein Teil der alten Karte. Übernimmst du ihn, wird sie ausgesetzt.</p>}
      {sides.map((s) => (
        <div key={s.label}>
          <h2 className="text-sm">{s.label}</h2>
          <Markdown text={s.text} />
        </div>
      ))}
    </section>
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
        <TextArea
          rows={2}
          value={front}
          onChange={(e) => {
            setFront(e.target.value);
            if (e.target.value.trim()) save({ front: e.target.value });
          }}
        />
      </Field>
      {draft.cardType === 'steps' && (
        <Field label="Lösungsweg" hint="Ein Schritt pro Zeile">
          <TextArea
            rows={4}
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
        <TextArea
          rows={2}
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
