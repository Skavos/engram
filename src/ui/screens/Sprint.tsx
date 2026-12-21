import { useCallback, useEffect, useRef, useState } from 'react';
import { GRADES, isNew, type Grade } from '../../core/scheduler';
import { createSession, currentCardId, isFinished, recordAnswer, skipCurrent, type SessionKind, type SessionState } from '../../core/session';
import type { Card, Deck } from '../../core/types';
import { recordReview, setSuspended, uid } from '../../db/repo';
import { deckMetric, loadDayContext, sessionQueue } from '../plan';
import { navigate } from '../router';
import { setLastSummary } from '../sessionStore';
import { Markdown } from '../components/Markdown';
import { CardAnswer, CardPrompt, successesOf } from '../components/CardFace';
import { Menu, PrimaryButton, QuietButton } from '../components/ui';

/** §5: „Lösung zeigen“ becomes fully active after ~1.5 s. */
const REVEAL_DELAY_MS = 1500;
/** §5: about every 5th card asks for 2–5 keywords first. */
const NUDGE_PROBABILITY = 0.2;

interface Loaded {
  deck: Deck;
  cards: Map<string, Card>;
  session: SessionState;
  before: ReturnType<typeof deckMetric>;
  startedAt: number;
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
      const { cards } = sessionQueue(ctx, deck, kind);
      if (cards.length === 0) return alive && setState('empty');
      const deckCards = ctx.cards.filter((c) => c.deckId === deck.id);
      if (!alive) return;
      setState({
        deck,
        cards: new Map(deckCards.map((c) => [c.id, c])),
        session: createSession(uid(), deck.id, kind, cards.map((c) => c.id)),
        before: deckMetric(deck, deckCards, ctx.now),
        startedAt: Date.now(),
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
      minutes: Math.max(1, Math.round((Date.now() - s.startedAt) / 60_000)),
      metricLabel: s.before.label,
      before: s.before.value,
      after: after.value,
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
  const progress = s.session.position / Math.max(1, s.session.queue.length);

  return (
    <CardView
      key={`${s.session.position}:${card.id}`}
      card={card}
      progress={progress}
      onRate={async (grade, durationMs) => {
        const updated = await recordReview(card.id, grade, s.session.id, durationMs);
        s.cards.set(updated.id, updated);
        const session = recordAnswer(s.session, card.id, grade);
        if (isFinished(session)) finish(s, session);
        else setState({ ...s, session });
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
  const shownAt = useRef(Date.now());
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
        await onRate(grade, Date.now() - shownAt.current);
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
                  {hasDetails && !details && (
                    <QuietButton className="-ml-6 mt-2" onClick={() => setDetails(true)}>
                      Erklärung &amp; Quelle
                    </QuietButton>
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

      <div className="sticky bottom-0 bg-paper/95 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur">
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
              <div className="mb-2 flex justify-center gap-2">
                <RateChip onClick={() => void rate(GRADES.hard)}>Mühsam</RateChip>
                <RateChip onClick={() => void rate(GRADES.easy)}>Sofort da</RateChip>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void rate(GRADES.again)}
                  className="min-h-14 rounded-2xl border border-line bg-surface text-base font-medium text-ink transition-transform duration-150 ease-out active:scale-[0.98]"
                >
                  Noch nicht
                </button>
                <button
                  type="button"
                  onClick={() => void rate(GRADES.good)}
                  className="min-h-14 rounded-2xl bg-accent text-base font-medium text-accent-ink transition-transform duration-150 ease-out active:scale-[0.98]"
                >
                  Gewusst
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RateChip({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-12 rounded-full px-4 text-sm text-muted transition-colors duration-150 hover:text-ink"
    >
      {children}
    </button>
  );
}
