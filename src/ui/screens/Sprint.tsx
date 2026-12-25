import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { learningDayKey } from '../../core/time';
import type { Card, Deck } from '../../core/types';
import { recordPractice, recordReview, setSuspended, uid } from '../../db/repo';
import { toneOf, type Tone } from '../../core/tones';
import { deckMetric, deckOutlook, fullRound, goalBudget, loadDayContext, sessionQueue } from '../plan';
import { pausedRound, pauseRound, setRest } from '../paused';
import { navigate } from '../router';
import { beginRound } from '../round';
import { setEnding, stepOf, takeBack, type Step } from '../lastStep';
import { isPractice, withAnswer } from '../../core/checking';
import { checkedToday, saveChecked } from '../checked';
import { setLastSummary } from '../sessionStore';
import { Markdown } from '../components/Markdown';
import { CardAnswer, CardPrompt, revealsInPlace, successesOf } from '../components/CardFace';
import { IndexCard, NameTab } from '../components/IndexCard';
import { Disclosure, GradeButton, Menu, PrimaryButton, QuietButton, UndoButton } from '../components/ui';

/** §5: „Antwort zeigen“ becomes fully active after ~1.5 s. */
const REVEAL_DELAY_MS = 1500;
/** The grades stand where „Antwort zeigen“ was: a second tap of the same finger must not answer the card unread. */
const GRADE_DELAY_MS = 400;
const LEAVE_MS = 240;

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

/** Minutes for what is still open in a round: its time, or less if fewer cards are left. */
function restMinutes(s: Loaded): number {
  const cardsMs = ((s.session.queue.length - s.session.position) * 60_000) / s.cpm;
  const timeMs = s.budgetMs === null ? Infinity : s.budgetMs - s.activeMs;
  // Time already up: only missed cards are left.
  return shownMinutes(timeMs > 0 ? Math.min(timeMs, cardsMs) : cardsMs);
}

/** Moves the page so that the answer is in view above the buttons – no further than needed, its first line stays below `top`. */
function showAnswer(answer: HTMLElement, footer: HTMLElement) {
  const { top, bottom } = answer.getBoundingClientRect();
  const by = Math.min(bottom + 16 - footer.getBoundingClientRect().top, top - 72);
  if (by > 0) window.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/**
 * The answered card is taken off the pile, the next one already lies under it: „Gewusst“ goes up and away,
 * „Noch nicht“ down and back in, where it will come from again. Copied before the answer is saved, played
 * only once it is.
 */
function leaving(card: HTMLElement, footer: HTMLElement): (grade: Grade) => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined;
  const { left, top, width, height } = card.getBoundingClientRect();
  const start = top + card.clientTop + window.scrollY; // where the next card begins, under its coloured edge
  const room = footer.getBoundingClientRect().top - start;
  const copy = card.cloneNode(true) as HTMLElement;
  Object.assign(copy.style, { position: 'absolute', top: `${top - start}px`, width: '100%', height: `${height}px` });
  // Under the buttons and below the tab, which stays: the next card is from the same deck.
  const stage = document.createElement('div');
  stage.inert = true;
  stage.dataset.tone = card.closest<HTMLElement>('[data-tone]')?.dataset.tone;
  Object.assign(stage.style, { position: 'fixed', zIndex: '5', overflow: 'hidden', left: `${left}px`, top: `${start}px`, width: `${width}px`, height: `${room}px` });
  stage.append(copy);
  return (grade) => {
    document.body.append(stage);
    const by = grade === GRADES.again ? room : -room - (start - top);
    void copy.animate([{}, { transform: `translateY(${by}px)` }], { duration: LEAVE_MS, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)', fill: 'forwards' }).finished.catch(() => undefined).then(() => stage.remove());
  };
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
  /** Where the progress line stood last: every card is a new view, and the line moves on from there. */
  const shown = useRef(0);
  useWakeLock();

  const finish = useCallback((s: Loaded, session: SessionState) => {
    const step = s.past.at(-1);
    setEnding(step ? { route: { name: 'sprint', deckId, kind, topic }, step } : null);
    const now = new Date();
    const next = currentCardId(session);
    setRest(
      next
        ? { route: { name: 'sprint', deckId, kind, topic }, round: { ...s, session }, card: { id: next, revealed: false, ms: 0 }, minutes: restMinutes(s), day: learningDayKey(now) }
        : null,
    );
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
      early: !!next,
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
        shown.current = next.progress;
        if (!isFinished(session)) setState(next);
        else if (session.answers.length > 0) finish(next, session);
        else setState('empty');
        return;
      }
      setRest(null); // a new round: what was left of the last one is planned again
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
      deckName={s.deck.name}
      card={card}
      progress={s.progress}
      shown={shown}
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
        return !isFinished(session);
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
  deckName,
  card,
  progress,
  shown,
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
  deckName: string;
  card: Card;
  progress: number;
  shown: { current: number };
  fineGrades: boolean;
  /** Not known earlier in this round. */
  missed: boolean;
  /** Back from editing this card: as it was left. */
  resumed?: { revealed: boolean; ms: number };
  /** Resolves once the answer is saved: true if another card follows. */
  onRate: (grade: Grade, durationMs: number) => Promise<boolean>;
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
  /** Tapped before it was ready: opens by itself then, nobody has to tap twice. */
  const wanted = useRef(false);
  const openedAt = useRef(-Infinity);
  const sheet = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const [bar, setBar] = useState(shown.current);
  // After a miss the explanation helps most, so it does not wait for a tap.
  const [details, setDetails] = useState(missed);

  // A long card before this one may have been scrolled down.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    shown.current = progress;
    const frame = requestAnimationFrame(() => setBar(progress));
    return () => cancelAnimationFrame(frame);
  }, [progress, shown]);

  const open = useCallback(() => {
    openedAt.current = performance.now();
    setRevealed(true);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setReady(true);
      if (wanted.current) open();
    }, REVEAL_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  const reveal = useCallback(() => {
    if (ready) open();
    else wanted.current = true;
  }, [ready, open]);

  useEffect(() => {
    if (!revealed || !answer.current || !footer.current || openedAt.current < 0) return;
    // Once it has unfolded.
    const t = window.setTimeout(() => showAnswer(answer.current!, footer.current!), 220);
    return () => window.clearTimeout(t);
  }, [revealed]);

  const rate = useCallback(
    async (grade: Grade) => {
      if (busy.current || performance.now() - openedAt.current < GRADE_DELAY_MS) return;
      busy.current = true;
      const leave = leaving(sheet.current!, footer.current!);
      try {
        if (await onRate(grade, visibleMs())) leave(grade);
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
            className="h-2.5 flex-1 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label="Fortschritt"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full bg-[var(--tone-swatch)] transition-[width] duration-200 ease-out"
              style={{ width: `${Math.min(99, bar * 100)}%` }}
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

        <IndexCard fill sheet={sheet} className="mt-1" tabs={<NameTab>{deckName}</NameTab>} note={isNew(card.fsrs) && 'Neu'}>
          <CardPrompt card={card} successes={successesOf(card.fsrs)} revealed={revealed} />

          <div
            className="grid transition-[grid-template-rows] duration-200 ease-out"
            style={{ gridTemplateRows: revealed ? '1fr' : '0fr' }}
            aria-hidden={!revealed}
          >
            <div className="overflow-hidden">
              {revealed && (!inPlace || hasDetails) && (
                <div ref={answer} className={`fade-in ${inPlace ? 'mt-2' : 'mt-5 border-t border-line-strong/40 pt-5'}`}>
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
        </IndexCard>
      </main>

      <footer ref={footer} className="sticky bottom-0 z-10 border-t border-line bg-paper pb-[var(--edge-bottom)]">
        <div className="mx-auto w-full max-w-measure px-6 pt-4">
          {!revealed ? (
            // Lies pressed down until it is ready, then it rises.
            <PrimaryButton big className="w-full" onClick={reveal} aria-disabled={!ready}>
              Antwort zeigen
            </PrimaryButton>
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
