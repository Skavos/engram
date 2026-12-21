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
  /** Goal blocks end by real minutes; extra rounds by their 10 cards. */
  budgetMs: number | null;
  /** Learning time so far (visible time per card, capped). */
  activeMs: number;
  /** Progress never steps back (a missed card coming back adds to the queue). */
  progress: number;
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
      const { cards } = sessionQueue(ctx, deck, kind, kind === 'fresh' ? getFreshCards() : []);
      if (cards.length === 0) return alive && setState('empty');
      const deckCards = ctx.cards.filter((c) => c.deckId === deck.id);
      if (!alive) return;
      setState({
        deck,
        cards: new Map(deckCards.map((c) => [c.id, c])),
        session: createSession(uid(), deck.id, kind, cards.map((c) => c.id)),
        before: deckMetric(deck, deckCards, ctx.now),
        cpm: ctx.cpm,
        budgetMs: kind === 'goal' ? goalBudget(ctx) : null,
        activeMs: 0,
        progress: 0,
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
      onRate={async (grade, durationMs) => {
        const updated = await recordReview(card.id, grade, s.session.id, Math.round(durationMs));
        s.cards.set(updated.id, updated);
        const activeMs = s.activeMs + cardTime(durationMs, s.cpm);
        let session = recordAnswer(s.session, card.id, grade);
        // Time is up: end after this card (one final repeat of a missed card at most).
        if (s.budgetMs !== null && activeMs >= s.budgetMs) session = wrapUp(session);
        const byCards = session.position / Math.max(1, session.queue.length);
        const byTime = s.budgetMs !== null ? activeMs / s.budgetMs : 0;
        const next = { ...s, session, activeMs, progress: Math.min(1, Math.max(s.progress, byCards, byTime)) };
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
  onRate,
  onEdit,
  onSuspend,
  onQuit,
}: {
  card: Card;
  progress: number;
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
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        reveal();
      } else if (revealed) {
        const map: Record<string, Grade> = { '1': GRADES.again, '2': GRADES.hard, '3': GRADES.good, '4': GRADES.easy };
        const g = map[e.key];
        if (g) void rate(g);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, reveal, rate]);

  const hasDetails = !!card.explanation || !!card.source;

  return (
    <div className="flex min-h-full flex-col">
      {/* §5: no nav, no timer – only a very thin, pale progress line */}
      <div className="fixed inset-x-0 top-0 z-10 h-0.5 bg-transparent">
        <div
          className="h-full bg-[var(--progress)] transition-[width] duration-200 ease-out"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
      <div className="mx-auto flex w-full max-w-measure flex-1 flex-col px-6">
        <div className="flex justify-end pt-2">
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
                      Erklärung &amp; Quelle
                    </Disclosure>
                  )}
                  {details && (
                    <div className="fade-in mt-4 space-y-2 text-muted">
                      {card.explanation && <Markdown text={card.explanation} className="!text-base" />}
                      {card.source && (
                        <p className="text-sm text-faint">
                          Quelle: {card.source.doc}
                          {card.source.page ? `, S. ${card.source.page}` : ''}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 bg-paper/95 pb-[var(--edge-bottom)] backdrop-blur">
        <div className="mx-auto w-full max-w-measure px-6 pt-3">
          {!revealed ? (
            <>
              {nudge && nudgeOpen && (
                <div className="mb-3 flex items-center gap-2">
                  <input
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="2–5 Stichworte (optional)"
                    aria-label="2–5 Stichworte"
                    className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none"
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
          ) : (
            <div className="fade-in">
              {/* „Mühsam“ / „Sofort da“ are finer shades of „Gewusst“ – grouped right above it. */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                <div className="col-start-2 flex gap-2" role="group" aria-label="Gewusst – genauer">
                  <RateChip label="Gewusst, aber mühsam" onClick={() => void rate(GRADES.hard)}>
                    Mühsam
                  </RateChip>
                  <RateChip label="Gewusst, sofort da" onClick={() => void rate(GRADES.easy)}>
                    Sofort da
                  </RateChip>
                </div>
                <SecondaryButton big className="col-start-1" onClick={() => void rate(GRADES.again)}>
                  Noch nicht
                </SecondaryButton>
                <PrimaryButton big onClick={() => void rate(GRADES.good)}>
                  Gewusst
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RateChip({ onClick, label, children }: { onClick: () => void; label: string; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="min-h-12 flex-1 rounded-full border border-line px-2 text-sm text-muted transition-colors duration-150 ease-out active:border-accent active:bg-accent-soft active:text-ink"
    >
      {children}
    </button>
  );
}
