import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type DraftCard } from '../../db/db';
import { acceptDraft, acceptRevision, discardDraft, discardSuggestions, dropDoubleDrafts, openSuggestions, undoDecision, setDraftTopic, updateDraft, type Decision } from '../../db/repo';
import { BATCH } from '../../core/checking';
import type { Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { contentChanged } from '../../core/leech';
import { knownTopics, topicKey, topicName } from '../../core/topics';
import { TopicInput } from '../components/TopicInput';
import { CardSides } from '../components/CardSides';
import { IndexCard, NameTab } from '../components/IndexCard';
import { Markdown } from '../components/Markdown';
import { Header, Menu, noticeAction, Page, PrimaryButton, QuietButton, Row, SecondaryButton, TextArea } from '../components/ui';
import { checkedLabel, checkLabel, WEIGHT_LABEL } from '../labels';
import { toneOf, type Tone } from '../../core/tones';
import { navigate, type Route } from '../router';
import { addChecked, removeChecked } from '../checked';
import { nextCheckedRound } from '../plan';
import { LEAVE_MS, leaving } from '../leaving';
import type { Card } from '../../core/types';

export function Review({ route, deckId }: { route: Route; deckId?: string }) {
  const [clean, setClean] = useState(false);
  useEffect(() => void dropDoubleDrafts().finally(() => setClean(true)), []);
  const drafts = useLiveQuery(async () => {
    if (!clean) return undefined;
    const all = await db.drafts.orderBy('importedAt').toArray();
    return deckId ? all.filter((d) => d.deckId === deckId) : all;
  }, [clean, deckId]);
  const decks = useLiveQuery(() => db.decks.toArray());
  const [batch, setBatch] = useState<string[] | null>(null);
  const [done, setDone] = useState(0);
  const [taken, setTaken] = useState(0);
  /** Decisions of this batch, for „Rückgängig“. */
  const [history, setHistory] = useState<Decision[]>([]);
  const [improving, setImproving] = useState<string | null>(null);
  const open = useLiveQuery(() => openSuggestions(deckId), [deckId]);
  /** Undefined while loading. */
  const checked = useLiveQuery(() => nextCheckedRound(), [done]);

  const startBatch = (list: DraftCard[]) => {
    setBatch(list.slice(0, BATCH).map((d) => d.id));
    setDone(0);
    setTaken(0);
    setHistory([]);
  };

  useEffect(() => {
    if (drafts && batch === null && drafts.length > 0) startBatch(drafts);
  }, [drafts, batch]);

  const undo = async () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    await undoDecision(last);
    if (last.card) {
      removeChecked(last.card.id, new Date());
      setTaken((n) => n - 1);
    }
    setDone((n) => n - 1);
  };

  const discardRest = () => {
    if (!open) return;
    const what = open.ids.length === 1 ? '1 übrigen Vorschlag' : `${open.ids.length} übrige Vorschläge`;
    const stays = open.begun > 0 ? ' Von schon aufgeteilten Karten bleiben die restlichen Teile zum Prüfen.' : '';
    if (window.confirm(`${what} verwerfen? Deine Karten bleiben, wie sie sind.${stays}`)) void discardSuggestions(deckId);
  };

  if (!drafts || !decks) return <Page route={route}>{null}</Page>;

  if (drafts.length === 0 && (batch === null || done === 0)) {
    return (
      <Page route={route}>
        <Header title="Karten prüfen" />
        <p className="mt-8 text-muted">Nichts zu prüfen.</p>
        <PrimaryButton className="mt-6 w-full" onClick={() => navigate({ name: 'create' })}>
          Karten erstellen
        </PrimaryButton>
      </Page>
    );
  }

  if (batch === null) return <Page route={route}>{null}</Page>;
  const current = batch ? drafts.find((d) => batch.includes(d.id)) : undefined;

  if (!current) {
    const left = drafts.length;
    const next = () => startBatch(drafts);
    const learn = checked && (
      <>
        {checkedLabel(checked)} ({checked.minutes} Min.)
      </>
    );
    const learnNow = () => checked && navigate({ name: 'sprint', deckId: checked.deck.id, kind: 'fresh' });
    return (
      <Page
        route={route}
        nav={false}
        footer={
          checked === undefined ? null : (
            <div className="space-y-2">
              {/* Checking on comes first: some distance between reading and recalling makes learning stick. */}
              {left > 0 ? (
                <>
                  <PrimaryButton big className="w-full" onClick={next}>
                    {checkLabel(left, BATCH)}
                  </PrimaryButton>
                  {learn && (
                    <SecondaryButton className="w-full" onClick={learnNow}>
                      {learn}
                    </SecondaryButton>
                  )}
                </>
              ) : learn ? (
                <PrimaryButton big className="w-full" onClick={learnNow}>
                  {learn}
                </PrimaryButton>
              ) : (
                <PrimaryButton big className="w-full" onClick={() => navigate({ name: 'home' })}>
                  Fertig
                </PrimaryButton>
              )}
              {left > 0 || learn ? (
                <QuietButton className="w-full" onClick={() => navigate({ name: 'home' })}>
                  Später
                </QuietButton>
              ) : (
                improving && (
                  <QuietButton className="w-full" onClick={() => navigate({ name: 'improve', deckId: improving })}>
                    Weitere Karten verbessern
                  </QuietButton>
                )
              )}
            </div>
          )
        }
      >
        <div className="pt-16">
          <h1 className="headline">
            {taken === 0 ? 'Nichts übernommen.' : `${taken} ${taken === 1 ? 'Karte' : 'Karten'} übernommen.`}
          </h1>
          <p className="mt-2 text-muted">
            {left > 0 ? `Noch ${left} zu prüfen.` : 'Alles durchgesehen.'}
          </p>
          {history.length > 0 && (
            <button type="button" className={`${noticeAction} mt-2`} onClick={() => void undo()}>
              Letzte Karte rückgängig
            </button>
          )}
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
      deckName={decks.find((d) => d.id === current.deckId)?.name}
      position={position}
      total={batch?.length ?? 0}
      onUndo={history.length > 0 ? () => void undo() : undefined}
      onDiscardRest={open && open.ids.length > 0 ? discardRest : undefined}
      onDecided={(card, old) => {
        setHistory((h) => [...h, { draft: current, old, card }]);
        if (current.revises) setImproving(current.deckId);
        // Only what was new or reads differently now is worth learning right away.
        if (card && !card.suspended && (!old || card.id !== old.id || contentChanged(old, card))) {
          addChecked({ id: card.id, revised: card.id === current.revises }, new Date());
        }
        if (card) setTaken((n) => n + 1);
        setDone((n) => n + 1);
      }}
    />
  );
}

function DraftView({
  route,
  draft,
  tone,
  deckName,
  position,
  total,
  onUndo,
  onDiscardRest,
  onDecided,
}: {
  route: Route;
  draft: DraftCard;
  tone: Tone;
  deckName?: string;
  position: number;
  total: number;
  onUndo?: () => void;
  onDiscardRest?: () => void;
  onDecided: (accepted?: Card, old?: Card) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [topicOpen, setTopicOpen] = useState(false);
  const [topic, setTopic] = useState('');
  // A new topic may just be another name for one that exists: said here, and changed for all its cards at once.
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const group = useLiveQuery(async () => {
    const key = topicKey(draft.topic);
    if (!key) return { isNew: false, ids: [draft.id] };
    const known = knownTopics(await db.cards.where('deckId').equals(draft.deckId).toArray());
    if (known.length === 0 || known.some((t) => topicKey(t) === key)) return { isNew: false, ids: [draft.id] };
    const same = (await db.drafts.where('deckId').equals(draft.deckId).toArray()).filter((d) => !d.revises && topicKey(d.topic) === key);
    return { isNew: true, ids: same.map((d) => d.id) };
  }, [draft.id, draft.topic, draft.deckId]);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  // undefined while loading, null: there is no old card (any more) – then this is simply a new one.
  const found = useLiveQuery(async () => (draft.revises ? ((await db.cards.get(draft.revises)) ?? null) : null), [draft.revises]);
  const old = draft.revises ? found : null;

  const sheet = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const [opened] = useState(() => performance.now());
  const busy = useRef(false);
  // A long card before this one may have been scrolled down.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  /** Taken goes up, anything else down. A second tap while the last card still leaves would decide unseen. */
  const settle = async (to: 'up' | 'down', save: () => Promise<Card | undefined | null | void>) => {
    if (busy.current || performance.now() - opened < LEAVE_MS) return;
    busy.current = true;
    const leave = leaving(sheet.current!, buttons.current!);
    try {
      const card = await save();
      if (to === 'up' && !card) return;
      leave(to);
      onDecided(card ?? undefined, card ? (old ?? undefined) : undefined);
    } finally {
      busy.current = false;
    }
  };
  const decide = (w: Weight | 'discard') =>
    w === 'discard' ? settle('down', () => discardDraft(draft.id)) : settle('up', () => acceptDraft(draft, w, note.trim() || undefined));
  const takeRevision = () => settle('up', () => acceptRevision(draft));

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
          <div ref={buttons}>
            <PrimaryButton big className="w-full" onClick={() => void takeRevision()}>
              {draft.keeps ? 'Nur diese behalten' : 'Übernehmen'}
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => void decide('discard')}>
              {draft.keeps ? 'Beide behalten' : draft.split ? 'Verwerfen' : old.suspended ? 'Ausgesetzt lassen' : contentChanged(old, draft) ? 'Alte behalten' : 'So lassen'}
            </QuietButton>
          </div>
        ) : (
          <div ref={buttons}>
            {draft.weight && draft.why && <p className="text-center text-sm">{`${WEIGHT_LABEL[draft.weight]}: ${draft.why}`}</p>}
            <p className="text-center text-sm text-muted">Übernehmen als</p>
            <div className="mt-2 flex min-h-14 flex-wrap gap-2">
              {([1, 2, 3] as Weight[]).map((w) => {
                // What the material speaks for is filled; every choice stays one tap.
                const Button = w === draft.weight ? PrimaryButton : SecondaryButton;
                return (
                  // One size, so that the row keeps its height with and without a suggestion.
                  <Button key={w} className="min-w-fit flex-1 !min-h-[51px] !px-2 !text-base leading-tight" onClick={() => void decide(w)}>
                    {WEIGHT_LABEL[w]}
                  </Button>
                );
              })}
            </div>
            <QuietButton className="mt-1 w-full" onClick={() => void decide('discard')}>
              Verwerfen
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
            <span className="text-sm tabular-nums text-muted">
              {position} von {total}
            </span>
            {onUndo && !editing && (
              <button type="button" aria-label="Letzte Karte rückgängig" className="flex h-12 w-12 items-center justify-center text-ink" onClick={onUndo}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />
                </svg>
              </button>
            )}
            {!editing && (
              <Menu
                items={[
                  ...(draft.keeps ? [] : [{ label: 'Karte bearbeiten', onSelect: () => setEditing(true) }]),
                  ...(onDiscardRest ? [{ label: 'Übrige Vorschläge verwerfen', onSelect: onDiscardRest }] : []),
                  { label: 'Prüfen beenden', onSelect: () => navigate({ name: 'home' }) },
                ]}
              />
            )}
          </>
        }
      />

      <IndexCard sheet={sheet} className="mt-4" tabs={<NameTab>{deckName}</NameTab>}>
        {editing ? (
          <DraftSides draft={draft} />
        ) : (
          <>
            <CardPrompt card={draft} successes={0} />
            <div className="mt-5 border-t border-line pt-5">
              <CardAnswer card={draft} successes={0} />
            </div>
            {draft.source && (
              <p className="mt-5 text-sm text-muted">
                {draft.source.doc}
                {draft.source.page ? `, S. ${draft.source.page}` : ''}
              </p>
            )}
          </>
        )}
      </IndexCard>
      {!editing && old && <Before draft={draft} old={old} />}
      {!editing && old === null && (
        <Row
          small
          name="Thema"
          value={topicOpen ? '' : `${topicName(draft.topic ?? '') || 'keins'}${group?.isNew ? ', neu' : ''}`}
          open={topicOpen}
          onToggle={() => {
            setTopicIds(group?.ids ?? [draft.id]);
            setTopic(draft.topic ?? '');
            setTopicOpen((o) => !o);
          }}
        >
          <TopicInput
            deckId={draft.deckId}
            value={topic}
            onChange={(t) => {
              setTopic(t);
              void setDraftTopic(topicIds, t.trim() || undefined);
            }}
          />
          {topicIds.length > 1 && <p className="mt-2 text-sm text-muted">Gilt für alle {topicIds.length} neuen Karten mit diesem Thema.</p>}
        </Row>
      )}
      {!editing && old === null && (
        <Row small name="Erklärung" value={noteOpen ? '' : note.trim() || 'keine'} open={noteOpen} onToggle={() => setNoteOpen((o) => !o)}>
          <TextArea
            autoFocus
            rows={1}
            aria-label="Erklärung"
            placeholder="In eigenen Worten oder ein Beispiel"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Row>
      )}
    </Page>
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.');

/** What the card says today – only the sides that would change, or all of it when it is split. */
function Before({ draft, old }: { draft: DraftCard; old: Card }) {
  const intro = [
    old.suspended && !draft.split && 'Bisher ausgesetzt.',
    draft.keeps && 'Beide fragen dasselbe ab, die untere wird ausgesetzt.',
    draft.weight && draft.weight !== old.weight && `Bisher ${WEIGHT_LABEL[old.weight]}, Vorschlag ${WEIGHT_LABEL[draft.weight]}.`,
    draft.why && sentence(draft.why),
    draft.split && 'Ein Teil der alten Karte, sie wird dafür ausgesetzt.',
  ].filter(Boolean);
  const steps = (c: { steps?: string[] }) => (c.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join('\n');
  const sides = [
    { label: draft.keeps ? 'Fragt dasselbe' : 'Frage bisher', text: old.front, changed: old.front !== draft.front },
    { label: 'Lösungsweg bisher', text: steps(old), changed: steps(old) !== steps(draft) },
    { label: draft.keeps ? 'Antwort' : 'Antwort bisher', text: old.back, changed: old.back !== draft.back },
  ].filter((s) => s.text && (draft.split || draft.keeps || s.changed));
  return (
    <section className="mt-6 space-y-5">
      {intro.length > 0 && <p className="text-sm text-muted">{intro.join(' ')}</p>}
      {sides.map((s) => (
        <div key={s.label}>
          <h2 className="mb-1 text-sm text-muted">{s.label}</h2>
          <Markdown text={s.text} className="text-muted" />
        </div>
      ))}
    </section>
  );
}

/** Small fixes instead of discarding a nearly-right card. Saves as you type. */
function DraftSides({ draft }: { draft: DraftCard }) {
  const [front, setFront] = useState(draft.front);
  const [back, setBack] = useState(draft.back);
  const [steps, setSteps] = useState(draft.steps ?? []);
  const save = (patch: Parameters<typeof updateDraft>[1]) => void updateDraft(draft.id, patch);
  return (
    <CardSides
      type={draft.cardType ?? 'basic'}
      pictures={false}
      front={front}
      back={back}
      steps={steps}
      onFront={(v) => {
        setFront(v);
        if (v.trim()) save({ front: v });
      }}
      onBack={(v) => {
        setBack(v);
        if (v.trim()) save({ back: v });
      }}
      onSteps={(v) => {
        setSteps(v);
        const lines = v.filter((l) => l.trim());
        if (lines.length >= 2) save({ steps: lines });
      }}
    />
  );
}
