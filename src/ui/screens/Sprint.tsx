import { useCallback, useEffect, useRef, useState } from 'react';
import { GRADES, isNew, type Grade } from '../../core/scheduler';
import {
  createSession,
  currentCardId,
  isFinished,
  recordAnswer,
  resumeSession,
  roundProgress,
  skipCurrent,
  wrapUp,
  type SessionKind,
  type SessionState,
} from '../../core/session';
import { cardTime, shownMinutes } from '../../core/goal';
import type { Card, Deck } from '../../core/types';
import { recordPractice, recordReview, setSuspended, uid } from '../../db/repo';
import { toneOf, type Tone } from '../../core/tones';
import { deckMetric, deckOutlook, fullRound, goalBudget, loadDayContext, sessionQueue } from '../plan';
import { pausedRound, pauseRound } from '../paused';
import { navigate } from '../router';
import { beginRound } from '../round';
import { setEnding, stepOf, takeBack, type Step } from '../lastStep';
import { isPractice, withAnswer } from '../../core/checking';
import { checkedToday, saveChecked } from '../checked';
import { setLastSummary } from '../sessionStore';
import { Markdown } from '../components/Markdown';
import { CardAnswer, CardPrompt, revealsInPlace, successesOf } from '../components/CardFace';
import { Disclosure, GradeButton, Menu, PrimaryButton, QuietButton, UndoButton } from '../components/ui';

/** §5: „Antwort zeigen“ becomes fully active after ~1.5 s. */
const REVEAL_DELAY_MS = 1500;

interface Loaded {
  deck: Deck;
  cards: Map<string, Card>;
  /** The cards as they were at the start, for „before“ on the end screen. */
  initial: Map<string, Card>;
  session: SessionState;
  cpm: number;
  fineGrades: boolean;
  /** Goal blocks end by real minutes; extra rounds by their 10 cards. */
  budgetMs: number | null;
  /** Learning time so far (visible time per card, capped). */
  activeMs: number;
  /** „Alle durchgehen“: cards of the round done before a break. */
  earlier: number;
  /** 0–1, never steps back. */
  progress: number;
  /** Gentle re-entry after a pause – the end screen welcomes the return. */
  reentry: boolean;
  /** Steps of this round that can be taken back, the last one at the end. */
  past: Step<Loaded>[];
  /** The card whose answer was just taken back: open again, so it can be answered at once. */
  reopened?: { id: string; ms: number };
}

/** Time a card is actually on screen – a tab or app switch in between does not count. */
function useVisibleClock(startMs: number): () => number {
  const acc = useRef(startMs);
  const since = useRef<number | null>(document.visibilityState === 'visible' ? performance.now() : null);
  useEffect(() => {
    const onChange = () => {
      const now = performance.now();
      if (document.visibilityState === 'visible') {
        if (since.current === null) since.current = now;
      } else if (since.current !== null) {
        acc.current += now - since.current;
        since.current = null;
      }
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return useCallback(() => acc.current + (since.current !== null ? performance.now() - since.current : 0), []);
}

/** Moves only with an answer, never by itself: a running clock would push. */
function withProgress(s: Loaded): Loaded {
  const time = s.budgetMs === null ? 0 : s.activeMs / s.budgetMs;
  return { ...s, progress: Math.max(s.progress, roundProgress(s.session, { earlier: s.earlier, time })) };
}

/** Keep the screen on while thinking about a card (no dimming mid-answer). */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const acquire = async () => {
      try {
        if (alive && document.visibilityState === 'visible' && 'wakeLock' in navigator) {
          lock = await navigator.wakeLock.request('screen');
        }
      } catch {
        /* not available (battery saver etc.) – fine */
      }
    };
    void acquire();
    const onVisible = () => void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

export function Sprint({ deckId, kind, topic }: { deckId: string; kind: SessionKind; topic?: string }) {
  const [state, setState] = useState<Loaded | null | 'empty'>(null);
  useWakeLock();

  const finish = useCallback((s: Loaded, session: SessionState) => {
    const step = s.past.at(-1);
    setEnding(step ? { route: { name: 'sprint', deckId, kind, topic }, step } : null);
    const now = new Date();
    // Compare the same cards at the same horizon, even after suspending one mid-round.
    const active = [...s.cards.values()].filter((c) => !c.suspended);
    const before = deckMetric(s.deck, active.map((c) => s.initial.get(c.id) ?? c), now);
    const after = deckMetric(s.deck, active, now);
    const ids = [...new Set(session.answers.map((a) => a.cardId))];
    const pick = (m: Map<string, Card>) => ids.map((i) => m.get(i)).filter((c): c is Card => !!c);
    const then = deckOutlook(s.deck, pick(s.cards), now);
    setLastSummary({
      tone: toneOf(s.deck),
      curvesBefore: deckOutlook(s.deck, pick(s.initial), now).curves,
      curvesAfter: then.curves,
      curveEnd: then.end,
      deckId: s.deck.id,
      deckName: s.deck.name,
      topic,
      kind: session.kind,
      answered: ids.length,
      minutes: s.activeMs < 60_000 ? 0 : shownMinutes(s.activeMs),
      returned: s.reentry,
      metricLabel: before.label,
      metricNote: before.note,
      before: before.value,
      after: after.value,
      missedIds: [
        ...new Set(session.answers.filter((a) => a.grade === GRADES.again).map((a) => a.cardId)),
      ],
    });
    navigate({ name: 'done' }, { replace: true });
  }, [deckId, kind, topic]);

  useEffect(() => {
    let alive = true;
    (async () => {
      let ctx = await loadDayContext();
      const deck = ctx.decks.find((d) => d.id === deckId);
      if (!deck) return alive && setState('empty');
      // Back from editing a card: the same round goes on, with the cards as they are now.
      const paused = pausedRound<Loaded>({ name: 'sprint', deckId, kind, topic });
      if (paused) {
        const now = new Map(ctx.cards.filter((c) => c.deckId === deckId).map((c) => [c.id, c]));
        const session = resumeSession(paused.round.session, (id) => now.get(id)?.suspended === false);
        const next = withProgress({ ...paused.round, deck, cards: now, session });
        if (!alive) return;
        if (!isFinished(session)) setState(next);
        else if (session.answers.length > 0) finish(next, session);
        else setState('empty');
        return;
      }
      let earlier = 0;
      if (kind === 'all') {
        const round = fullRound(ctx, deck, topic);
        if (!round.started || round.cards.length === 0) {
          beginRound(deck.id, new Date(), topic);
          ctx = { ...ctx, now: new Date() };
        } else earlier = round.done;
      }
      const { cards, mode } = sessionQueue(ctx, deck, kind, topic);
      if (cards.length === 0) return alive && setState('empty');
      const deckCards = ctx.cards.filter((c) => c.deckId === deck.id);
      if (!alive) return;
      setState(withProgress({
        deck,
        cards: new Map(deckCards.map((c) => [c.id, c])),
        initial: new Map(deckCards.map((c) => [c.id, c])),
        session: createSession(uid(), deck.id, kind, cards.map((c) => c.id)),
        cpm: ctx.cpm,
        fineGrades: !!ctx.settings.fineGrades,
        budgetMs: kind === 'goal' ? goalBudget(ctx) : null,
        activeMs: 0,
        earlier,
        progress: 0,
        reentry: mode === 'reentry',
        past: [],
      }));
    })().catch((e: unknown) => setState(() => { throw e; })); // to SafetyNet, not an empty page
    return () => {
      alive = false;
    };
  }, [deckId, kind, topic, finish]);

  if (state === null) return <div className="min-h-full" />;
  const id = state === 'empty' ? undefined : currentCardId(state.session);
  const card = id && state !== 'empty' ? state.cards.get(id) : undefined;
  if (state === 'empty' || !card) {
    return (
      <div className="mx-auto flex min-h-full max-w-measure flex-col justify-center gap-6 px-6">
        <p className="value">Hier ist gerade nichts offen.</p>
        <PrimaryButton onClick={() => navigate({ name: 'home' }, { replace: true })}>Zurück</PrimaryButton>
      </div>
    );
  }

  const s = state;
  const route = { name: 'sprint', deckId, kind, topic } as const;
  const paused = pausedRound<Loaded>(route);
  const last = s.past.at(-1);

  return (
    <CardView
      key={`${s.session.position}:${card.id}`}
      tone={toneOf(s.deck)}
      card={card}
      progress={s.progress}
      fineGrades={s.fineGrades}
      missed={s.session.failed.includes(card.id)}
      onRate={async (grade, durationMs) => {
        const now = new Date();
        const checked = checkedToday(now);
        const practice = isPractice(card, grade, checked);
        const ms = Math.round(durationMs);
        const step = await stepOf({ round: s, card, sessionId: s.session.id, ms, checked });
        const updated = practice
          ? await recordPractice(card.id, s.session.id, ms, now)
          : await recordReview(card.id, grade, s.session.id, ms, now);
        if (checked.length > 0) saveChecked(withAnswer(checked, card.id, grade), now);
        s.cards.set(updated.id, updated);
        const activeMs = s.activeMs + cardTime(durationMs, s.cpm);
        let session = recordAnswer(s.session, card.id, grade);
        // Time is up: only the missed cards still come back, until each was known once.
        if (s.budgetMs !== null && activeMs >= s.budgetMs) session = wrapUp(session);
        const next = withProgress({ ...s, session, activeMs, past: [...s.past, step], reopened: undefined });
        if (isFinished(session)) finish(next, session);
        else setState(next);
      }}
      resumed={
        s.reopened?.id === card.id
          ? { revealed: true, ms: s.reopened.ms }
          : paused?.round.session.position === s.session.position && paused.card.id === card.id
            ? paused.card
            : undefined
      }
      // Not if the card has been deleted or moved meanwhile.
      onUndo={
        last && s.cards.has(last.card.id)
          ? async () => {
              const past = s.past.slice(0, -1);
              if (!(await takeBack(last))) return setState({ ...s, past });
              s.cards.set(last.card.id, { ...s.cards.get(last.card.id)!, fsrs: last.card.fsrs, suspended: false });
              setState({ ...last.round, deck: s.deck, cards: s.cards, past, reopened: last.suspended ? undefined : { id: last.card.id, ms: last.ms } });
            }
          : undefined
      }
      onEdit={(revealed, ms) => {
        pauseRound({ route, round: s, card: { id: card.id, revealed, ms } });
        navigate({ name: 'cardEdit', id: card.id });
      }}
      onSuspend={async () => {
        const step = await stepOf({ round: s, card, sessionId: s.session.id, ms: 0, suspended: true, checked: [] });
        await setSuspended(card.id, true);
        s.cards.set(card.id, { ...card, suspended: true });
        const session = skipCurrent(s.session);
        const next = withProgress({ ...s, session, past: [...s.past, step], reopened: undefined });
        if (isFinished(session)) finish(next, session);
        else setState(next);
      }}
      onQuit={() => (s.session.answers.length > 0 ? finish(s, s.session) : navigate({ name: 'home' }, { replace: true }))}
    />
  );
}

function CardView({
  tone,
  card,
  progress,
  fineGrades,
  missed,
  resumed,
  onRate,
  onUndo,
  onEdit,
  onSuspend,
  onQuit,
}: {
  tone: Tone;
  card: Card;
  progress: number;
  fineGrades: boolean;
  /** Not known earlier in this round. */
  missed: boolean;
  /** Back from editing this card: as it was left. */
  resumed?: { revealed: boolean; ms: number };
  onRate: (grade: Grade, durationMs: number) => Promise<void>;
  /** Left out while there is nothing to take back. */
  onUndo?: () => Promise<void>;
  onEdit: (revealed: boolean, ms: number) => void;
  onSuspend: () => void;
  onQuit: () => void;
}) {
  const visibleMs = useVisibleClock(resumed?.ms ?? 0);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [revealed, setRevealed] = useState(resumed?.revealed ?? false);
  // After a miss the explanation helps most, so it does not wait for a tap.
  const [details, setDetails] = useState(missed);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), REVEAL_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);

  const reveal = useCallback(() => {
    if (ready) setRevealed(true);
  }, [ready]);

  const rate = useCallback(
    async (grade: Grade) => {
      if (busy.current) return;
      busy.current = true;
      try {
        await onRate(grade, visibleMs());
      } finally {
        busy.current = false;
      }
    },
    [onRate],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        if (e.target instanceof Element && e.target.closest('button, a, summary, select')) return;
        e.preventDefault();
        reveal();
      } else if (revealed) {
        const map: Record<string, Grade> = { '1': GRADES.again, '2': GRADES.hard, '3': GRADES.good, '4': GRADES.easy };
        const g = map[e.key];
        if (g && (fineGrades || g === GRADES.again || g === GRADES.good)) void rate(g);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, rate, fineGrades]);

  // While learning only the explanation matters; the source stays in the editor and in „Prüfen“.
  const percent = Math.min(99, Math.round(progress * 100));
  const hasDetails = !!card.explanation;
  const inPlace = revealsInPlace(card);

  return (
    <div className="flex min-h-full flex-col" data-tone={tone}>
      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col px-6">
        <h1 className="sr-only">Karte</h1>
        {/* §5: no nav, no timer – only a thin, pale progress line. It sits in the layout (not at
            the screen edge), so no camera cut-out or status bar can cover it. */}
        <div className="flex items-center gap-3 pt-2">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunk"
            role="progressbar"
            aria-label="Fortschritt"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full bg-[var(--tone-swatch)] transition-[width] duration-200 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
          {onUndo && (
            <UndoButton
              onClick={async () => {
                if (busy.current) return;
                busy.current = true;
                try {
                  await onUndo();
                } finally {
                  busy.current = false;
                }
              }}
            />
          )}
          <Menu
            items={[
              { label: 'Karte bearbeiten', onSelect: () => onEdit(revealed, visibleMs()) },
              { label: 'Karte aussetzen', onSelect: onSuspend },
              { label: 'Runde beenden', onSelect: onQuit },
            ]}
          />
        </div>

        <div className="fade-in flex-1 pb-6">
          {isNew(card.fsrs) && <p className="mb-2 text-sm text-muted">Neu</p>}
          <CardPrompt card={card} successes={successesOf(card.fsrs)} revealed={revealed} />

          <div
            className="grid transition-[grid-template-rows] duration-200 ease-out"
            style={{ gridTemplateRows: revealed ? '1fr' : '0fr' }}
            aria-hidden={!revealed}
          >
            <div className="overflow-hidden">
              {revealed && (!inPlace || hasDetails) && (
                <div className={`fade-in ${inPlace ? 'mt-2' : 'mt-6 border-t border-line pt-6'}`}>
                  {!inPlace && <CardAnswer card={card} successes={successesOf(card.fsrs)} />}
                  {hasDetails && (
                    <Disclosure className="mt-2" open={details} onToggle={() => setDetails((d) => !d)}>
                      Erklärung
                    </Disclosure>
                  )}
                  {details && (
                    <div className="fade-in mt-4 space-y-2 text-muted">
                      {card.explanation && <Markdown text={card.explanation} className="!text-base" />}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="sticky bottom-0 bg-paper/95 pb-[var(--edge-bottom)] backdrop-blur">
        <div className="mx-auto w-full max-w-measure px-6 pt-3">
          {!revealed ? (
            <>
              <PrimaryButton
                big
                className="w-full"
                onClick={reveal}
                aria-disabled={!ready}
                style={{ opacity: ready ? 1 : 0.45, transition: 'opacity 250ms ease-out' }}
              >
                Antwort zeigen
              </PrimaryButton>
            </>
          ) : (
            <div className="fade-in">
              {/* Two grades by default; the finer shades of „Gewusst“ only if switched on (Erweitert). */}
              {fineGrades && (
                <div className="mb-1 flex justify-center gap-2" role="group" aria-label="Gewusst, genauer">
                  <QuietButton className="text-sm" onClick={() => void rate(GRADES.hard)}>
                    Mühsam gewusst
                  </QuietButton>
                  <QuietButton className="text-sm" onClick={() => void rate(GRADES.easy)}>
                    Sofort gewusst
                  </QuietButton>
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-3">
                <GradeButton grade="again" onClick={() => void rate(GRADES.again)}>
                  Noch nicht
                </GradeButton>
                <GradeButton grade="good" onClick={() => void rate(GRADES.good)}>
                  Gewusst
                </GradeButton>
              </div>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
