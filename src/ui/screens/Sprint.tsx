import { useCallback, useEffect, useRef, useState } from 'react';
import { GRADES, isNew, type Grade } from '../../core/scheduler';
import {
  createSession,
  currentCardId,
  isFinished,
  recordAnswer,
  skipCurrent,
  wrapUp,
  type SessionKind,
  type SessionState,
} from '../../core/session';
import { cardTime, shownMinutes } from '../../core/goal';
import type { Card, Deck } from '../../core/types';
import { isLeech } from '../../core/leech';
import { isSurprisingMiss } from '../../core/feedback';
import { recordReview, setSuspended, uid } from '../../db/repo';
import { deckMetric, goalBudget, loadDayContext, sessionQueue } from '../plan';
import { navigate } from '../router';
import { getFreshCards, setLastSummary } from '../sessionStore';
import { Markdown } from '../components/Markdown';
import { CardAnswer, CardPrompt, successesOf } from '../components/CardFace';
import { Disclosure, Menu, PrimaryButton, QuietButton, SecondaryButton } from '../components/ui';

/** §5: „Lösung zeigen“ becomes fully active after ~1.5 s. */
const REVEAL_DELAY_MS = 1500;
/** §5: about every 5th card asks for 2–5 keywords first. */
const NUDGE_PROBABILITY = 0.2;

interface Loaded {
  deck: Deck;
  cards: Map<string, Card>;
  session: SessionState;
  before: ReturnType<typeof deckMetric>;
  cpm: number;
  fineGrades: boolean;
  /** Goal blocks end by real minutes; extra rounds by their 10 cards. */
  budgetMs: number | null;
  /** Learning time so far (visible time per card, capped). */
  activeMs: number;
  /** Cards this session is expected to take – the progress line moves per answered card. */
  planned: number;
  /** Progress never steps back (a missed card coming back adds to the queue). */
  progress: number;
  /** Gentle re-entry after a pause – the end screen welcomes the return. */
  reentry: boolean;
}

/** Time a card is actually on screen – a tab or app switch in between does not count. */
function useVisibleClock(): () => number {
  const acc = useRef(0);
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

/**
 * The progress line counts cards, never the clock (a running clock would push). A goal block ends
 * by time, so the expected number of cards is estimated from the own pace.
 */
function plannedCards(queued: number, budgetMs: number | null, cpm: number): number {
  if (budgetMs === null) return Math.max(1, queued);
  return Math.max(1, Math.min(queued, Math.round((budgetMs / 60_000) * cpm)));
}

/** One step per answer; it waits just short of the end until the session really is done. */
function progressAfter(prev: number, answered: number, planned: number): number {
  return Math.max(prev, Math.min(0.95, answered / planned));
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

export function Sprint({ deckId, kind }: { deckId: string; kind: SessionKind }) {
  const [state, setState] = useState<Loaded | null | 'empty'>(null);
  useWakeLock();

  useEffect(() => {
    let alive = true;
    (async () => {
      const ctx = await loadDayContext();
      const deck = ctx.decks.find((d) => d.id === deckId);
      if (!deck) return alive && setState('empty');
      const { cards, mode } = sessionQueue(ctx, deck, kind, kind === 'fresh' ? getFreshCards() : []);
      if (cards.length === 0) return alive && setState('empty');
      const deckCards = ctx.cards.filter((c) => c.deckId === deck.id);
      if (!alive) return;
      setState({
        deck,
        cards: new Map(deckCards.map((c) => [c.id, c])),
        session: createSession(uid(), deck.id, kind, cards.map((c) => c.id)),
        before: deckMetric(deck, deckCards, ctx.now),
        cpm: ctx.cpm,
        fineGrades: !!ctx.settings.fineGrades,
        budgetMs: kind === 'goal' ? goalBudget(ctx) : null,
        activeMs: 0,
        planned: plannedCards(cards.length, kind === 'goal' ? goalBudget(ctx) : null, ctx.cpm),
        progress: 0,
        reentry: mode === 'reentry',
      });
    })();
    return () => {
      alive = false;
    };
  }, [deckId, kind]);

  const finish = useCallback((s: Loaded, session: SessionState) => {
    const after = deckMetric(s.deck, [...s.cards.values()], new Date());
    setLastSummary({
      deckId: s.deck.id,
      deckName: s.deck.name,
      kind: session.kind,
      answered: session.answers.length,
      minutes: shownMinutes(s.activeMs),
      returned: s.reentry,
      metricLabel: s.before.label,
      before: s.before.value,
      after: after.value,
      leechIds: [
        ...new Set(session.answers.filter((a) => a.grade === GRADES.again).map((a) => a.cardId)),
      ].filter((cid) => {
        const c = s.cards.get(cid);
        return !!c && isLeech(c);
      }),
    });
    navigate({ name: 'done' }, { replace: true });
  }, []);

  if (state === null) return <div className="min-h-full" />;
  if (state === 'empty') {
    return (
      <div className="mx-auto flex min-h-full max-w-measure flex-col justify-center gap-6 px-6">
        <p className="font-read text-xl">Hier ist gerade nichts offen.</p>
        <PrimaryButton onClick={() => navigate({ name: 'home' }, { replace: true })}>Zurück</PrimaryButton>
      </div>
    );
  }

  const id = currentCardId(state.session);
  const card = id ? state.cards.get(id) : undefined;
  if (!card) return <div className="min-h-full" />;

  const s = state;

  return (
    <CardView
      key={`${s.session.position}:${card.id}`}
      card={card}
      progress={s.progress}
      fineGrades={s.fineGrades}
      onRate={async (grade, durationMs) => {
        const updated = await recordReview(card.id, grade, s.session.id, Math.round(durationMs));
        s.cards.set(updated.id, updated);
        const activeMs = s.activeMs + cardTime(durationMs, s.cpm);
        let session = recordAnswer(s.session, card.id, grade);
        // Time is up: end after this card (one final repeat of a missed card at most).
        if (s.budgetMs !== null && activeMs >= s.budgetMs) session = wrapUp(session);
        const next = { ...s, session, activeMs, progress: progressAfter(s.progress, session.answers.length, s.planned) };
        if (isFinished(session)) finish(next, session);
        else setState(next);
      }}
      onEdit={() => navigate({ name: 'cardEdit', id: card.id })}
      onSuspend={async () => {
        await setSuspended(card.id, true);
        const session = skipCurrent(s.session);
        if (isFinished(session)) finish(s, session);
        else setState({ ...s, session });
      }}
      onQuit={() => (s.session.answers.length > 0 ? finish(s, s.session) : navigate({ name: 'home' }, { replace: true }))}
    />
  );
}

function CardView({
  card,
  progress,
  fineGrades,
  onRate,
  onEdit,
  onSuspend,
  onQuit,
}: {
  card: Card;
  progress: number;
  fineGrades: boolean;
  onRate: (grade: Grade, durationMs: number) => Promise<void>;
  onEdit: () => void;
  onSuspend: () => void;
  onQuit: () => void;
}) {
  const visibleMs = useVisibleClock();
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [details, setDetails] = useState(false);
  const [nudge] = useState(() => Math.random() < NUDGE_PROBABILITY);
  const [nudgeOpen, setNudgeOpen] = useState(true);
  const [keywords, setKeywords] = useState('');
  /** A surprising miss: the card stays a moment longer (answer + explanation), time measured at the tap. */
  const [afterMiss, setAfterMiss] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), REVEAL_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);

  const reveal = useCallback(() => {
    if (ready) setRevealed(true);
  }, [ready]);

  const submit = useCallback(
    async (grade: Grade, durationMs: number) => {
      if (busy.current) return;
      busy.current = true;
      try {
        await onRate(grade, durationMs);
      } finally {
        busy.current = false;
      }
    },
    [onRate],
  );

  const rate = useCallback(
    (grade: Grade) => {
      if (afterMiss !== null) return;
      // Hypercorrection: a miss on a card that seemed safe – look at the answer once more.
      if (isSurprisingMiss(card.fsrs, grade, new Date())) {
        setAfterMiss(visibleMs());
        setDetails(true);
        return;
      }
      void submit(grade, visibleMs());
    },
    [afterMiss, card.fsrs, submit],
  );

  const goOn = useCallback(() => {
    if (afterMiss !== null) void submit(GRADES.again, afterMiss);
  }, [afterMiss, submit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        reveal();
      } else if (afterMiss !== null) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          goOn();
        }
      } else if (revealed) {
        const map: Record<string, Grade> = { '1': GRADES.again, '2': GRADES.hard, '3': GRADES.good, '4': GRADES.easy };
        const g = map[e.key];
        if (g) rate(g);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, rate, afterMiss, goOn]);

  // While learning only the explanation matters; the source stays in the editor and in „Prüfen“.
  const hasDetails = !!card.explanation;

  return (
    <div className="flex min-h-full flex-col">
      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col px-6">
        <h1 className="sr-only">Karte</h1>
        {/* §5: no nav, no timer – only a thin, pale progress line. It sits in the layout (not at
            the screen edge), so no camera cut-out or status bar can cover it. */}
        <div className="flex items-center gap-3 pt-2">
          <div
            className="h-1 flex-1 overflow-hidden rounded-full bg-sunk"
            role="progressbar"
            aria-label="Fortschritt"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className="h-full rounded-full bg-[var(--progress)] transition-[width] duration-200 ease-out"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <Menu
            items={[
              { label: 'Karte bearbeiten', onSelect: onEdit },
              { label: 'Karte aussetzen', onSelect: onSuspend },
              { label: 'Sprint beenden', onSelect: onQuit },
            ]}
          />
        </div>

        <div className="fade-in flex-1 pb-6">
          {isNew(card.fsrs) && <p className="mb-2 text-xs uppercase tracking-wider text-faint">Neu</p>}
          <CardPrompt card={card} successes={successesOf(card.fsrs)} />

          <div
            className="grid transition-[grid-template-rows] duration-200 ease-out"
            style={{ gridTemplateRows: revealed ? '1fr' : '0fr' }}
            aria-hidden={!revealed}
          >
            <div className="overflow-hidden">
              {revealed && (
                <div className="fade-in mt-6 border-t border-line pt-6">
                  <CardAnswer card={card} successes={successesOf(card.fsrs)} />
                  {keywords.trim() && (
                    <p className="mt-4 text-sm text-faint">Deine Stichworte: {keywords.trim()}</p>
                  )}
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
              {nudge && nudgeOpen && (
                <div className="mb-3 flex items-center gap-2">
                  <input
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="2–5 Stichworte"
                    aria-label="2–5 Stichworte"
                    className="min-h-12 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-4 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                  />
                  <QuietButton className="shrink-0 px-3" onClick={() => setNudgeOpen(false)}>
                    Überspringen
                  </QuietButton>
                </div>
              )}
              <PrimaryButton
                big
                className="w-full"
                onClick={reveal}
                aria-disabled={!ready}
                style={{ opacity: ready ? 1 : 0.45, transition: 'opacity 250ms ease-out' }}
              >
                Lösung zeigen
              </PrimaryButton>
            </>
          ) : afterMiss !== null ? (
            <div className="fade-in">
              <p className="mb-3 text-center text-sm text-muted">
                Überraschend? Gerade solche Fehler merkt man sich danach gut.
              </p>
              <PrimaryButton big className="w-full" onClick={goOn}>
                Weiter
              </PrimaryButton>
            </div>
          ) : (
            <div className="fade-in">
              {/* Two grades by default; the finer shades of „Gewusst“ only if switched on (Erweitert). */}
              {fineGrades && (
                <div className="mb-1 flex justify-center gap-2" role="group" aria-label="Gewusst – genauer">
                  <QuietButton className="text-sm" onClick={() => rate(GRADES.hard)}>
                    Mühsam gewusst
                  </QuietButton>
                  <QuietButton className="text-sm" onClick={() => rate(GRADES.easy)}>
                    Sofort gewusst
                  </QuietButton>
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-3">
                <SecondaryButton big onClick={() => rate(GRADES.again)}>
                  Noch nicht
                </SecondaryButton>
                <PrimaryButton big onClick={() => rate(GRADES.good)}>
                  Gewusst
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
