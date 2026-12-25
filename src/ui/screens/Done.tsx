import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { plainPreview } from '../markdown';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { extraQueue, loadDayContext, nextCheckedRound, nextGoalBlock, roundLeft, todaysGoal, tomorrowPreview, weekNow, type CheckedRound, type DayGoal as Goal, type PlanOption, type RoundInfo, type Week } from '../plan';
import { weekLabel, checkedLabel, decksToday, roundLabel, tomorrowLabel } from '../labels';
import { getEnding, setEnding, takeBack } from '../lastStep';
import { pauseRound } from '../paused';
import { navigate } from '../router';
import { getLastSummary } from '../sessionStore';
import { CurveAxis, Curves, RISE_MS } from '../components/Curves';
import { DayGoal } from '../components/DayGoal';
import { Stat } from '../components/Stat';
import { WeekDots } from '../components/WeekDots';
import { Disclosure, Link, PrimaryButton, QuietButton, SecondaryButton, Slab, UndoButton } from '../components/ui';
import { CuePicker } from '../components/CuePicker';
import { toneOf } from '../../core/tones';
import { planLine, shouldAskForCue } from '../../core/habit';
import { getSettings, slippingOf, updateSettings } from '../../db/repo';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}\u00a0%`);

/** Counts from the value before the session to the one after, together with the lines above. */
function Rising({ from, to }: { from: number | null; to: number }) {
  const [v, setV] = useState(from ?? to);
  useEffect(() => {
    if (from === null || matchMedia('(prefers-reduced-motion: reduce)').matches) return setV(to);
    let frame = 0;
    const start = performance.now() + 200;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / RISE_MS));
      setV(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return (
    <>
      <span aria-hidden="true">{pct(v)}</span>
      <span className="sr-only">{pct(to)}</span>
    </>
  );
}

export function Done() {
  const summary = getLastSummary();
  const [tomorrow, setTomorrow] = useState<Goal | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [ending, setEndingShown] = useState(getEnding);
  const [nothingLeft, setNothingLeft] = useState(false);
  const [nextBlock, setNextBlock] = useState<PlanOption | null | undefined>(undefined);
  /** Cards still open if a round through the whole deck was interrupted. */
  const [left, setLeft] = useState<RoundInfo | null>(null);
  const [checked, setChecked] = useState<CheckedRound | null>(null);
  const draftsLeft = useLiveQuery(() => db.drafts.count()) ?? 0;

  useEffect(() => {
    void tomorrowPreview().then(setTomorrow);
    void weekNow().then(setWeek);
    void todaysGoal().then(setGoal);
    if (summary?.kind === 'fresh')
      void nextCheckedRound().then((round) => {
        setChecked(round);
        setNextBlock(null);
      });
    else if (summary)
      void Promise.all([nextGoalBlock(), summary.kind === 'all' ? roundLeft(summary.deckId, new Date(), summary.topic) : null]).then(([block, open]) => {
        setLeft(open);
        setNextBlock(block);
      });
  }, [summary]);

  useEffect(() => {
    if (!summary) navigate({ name: 'home' }, { replace: true });
  }, [summary]);
  if (!summary) return null;
  // Without the name of the open one: too long for this column, it stands on the start page.
  const today = week && decksToday({ ...week.today, open: undefined });

  const reopen = async () => {
    const e = getEnding();
    setEnding(null);
    setEndingShown(null);
    if (!e || !(await takeBack(e.step))) return;
    const { round, card, ms, suspended } = e.step;
    pauseRound({ route: e.route, round, card: { id: card.id, revealed: !suspended, ms } });
    navigate(e.route, { replace: true });
  };

  const moreCards = async () => {
    const ctx = await loadDayContext();
    const own = ctx.decks.find((d) => d.id === summary.deckId);
    const deck =
      (own && extraQueue(ctx, own).length > 0 ? own : undefined) ??
      ctx.decks.find((d) => extraQueue(ctx, d).length > 0);
    if (deck) navigate({ name: 'sprint', deckId: deck.id, kind: 'extra' }, { replace: true });
    else setNothingLeft(true);
  };

  return (
    <div className="mx-auto flex min-h-full max-w-measure flex-col px-6" data-tone={summary.tone}>
      <main className="flex-1">
        <Slab className="card-in pb-5">
          <div className="flex min-h-12 items-end justify-between gap-3 pt-6">
            <p className="min-w-0 break-words text-muted">{summary.deckName}</p>
            {/* The last answer of a round can be a slip as well. */}
            {ending && <UndoButton className="-mt-4 !-mr-3" onClick={() => void reopen()} />}
          </div>
          {/* Milkman et al. 2021: rewarding the return after a break worked best of 54 nudges. */}
          <h1 className="headline mt-1">
            {summary.returned ? 'Schön, dass du wieder da bist.' : summary.kind === 'extra' ? 'Extra-Runde geschafft.' : 'Runde geschafft.'}
          </h1>
          <p className="mt-2 text-muted">
            {summary.answered === 0 ? 'Keine Karte beantwortet.' : (
              <>{summary.answered} {summary.answered === 1 ? 'Karte' : 'Karten'} in {summary.minutes ? `etwa ${summary.minutes} Min.` : 'unter einer Minute.'}</>
            )}
          </p>
          {summary.curvesAfter.length > 0 && (
            <>
              <Curves rise before={summary.curvesBefore} curves={summary.curvesAfter} className="mt-6 h-32" />
              <CurveAxis end={summary.curveEnd} />
              {summary.curvesBefore.length > 0 && <p className="text-sm text-muted">Gepunktet: vor dieser Runde</p>}
            </>
          )}
        </Slab>

        {/* Where to stop: how much of today's recommendation is left. Keeps its place while it loads. */}
        <div className="mt-6 min-h-20">{goal && <DayGoal className="fade-in" goal={goal} />}</div>

        {/* Side by side, or below each other with a very large system font. */}
        <dl className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-x-6">
          {summary.after !== null && (
            <Stat label={summary.metricLabel} value={<Rising from={summary.before} to={summary.after} />}>
              {[summary.metricNote, summary.before !== null && pct(summary.before) !== pct(summary.after) && `vorher ${pct(summary.before)}`]
                .filter(Boolean)
                .join(', ')}
            </Stat>
          )}
          {week && (
            <Stat label="Diese Woche" value={weekLabel(week.count)}>
              <WeekDots week={week} />
              {today && <span className="mt-1 block">{today}</span>}
            </Stat>
          )}
        </dl>
        {tomorrow && !nextBlock && (
          <p className="mt-6 text-sm text-muted">
            {tomorrowLabel(tomorrow)}
          </p>
        )}
        <AskCue />
        <Slipping ids={summary.missedIds ?? []} />
      </main>

      <footer className="sticky bottom-0 -mx-6 bg-paper px-6 pb-[var(--edge-bottom)] pt-4">
        {nextBlock === undefined ? null : left ? (
          <>
            <PrimaryButton
              className="w-full"
              onClick={() => navigate({ name: 'sprint', deckId: summary.deckId, kind: 'all', topic: summary.topic }, { replace: true })}
            >
              {roundLabel(left)}
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
              Später weiter
            </QuietButton>
          </>
        ) : nextBlock ? (
          <>
            {/* In the colour of the deck it leads to. */}
            <div data-tone={toneOf(nextBlock.deck)}>
              <PrimaryButton
                className="w-full"
                onClick={() => navigate({ name: 'sprint', deckId: nextBlock.deck.id, kind: 'goal' }, { replace: true })}
              >
                {nextBlock.deck.id === summary.deckId
                  ? `Weiter (${nextBlock.minutes} Min.)`
                  : `Weiter mit ${nextBlock.deck.name} (${nextBlock.minutes} Min.)`}
              </PrimaryButton>
            </div>
            <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
              Später weiter
            </QuietButton>
          </>
        ) : (
          summary.kind === 'fresh' && (checked || draftsLeft > 0) ? (
            <>
              {checked && (
                <PrimaryButton className="w-full" onClick={() => navigate({ name: 'sprint', deckId: checked.deck.id, kind: 'fresh' }, { replace: true })}>
                  {checkedLabel(checked)}
                </PrimaryButton>
              )}
              {draftsLeft > 0 &&
                (checked ? (
                  <SecondaryButton className="mt-2 w-full" onClick={() => navigate({ name: 'review' }, { replace: true })}>
                    Weiter prüfen ({draftsLeft})
                  </SecondaryButton>
                ) : (
                  <PrimaryButton className="w-full" onClick={() => navigate({ name: 'review' }, { replace: true })}>
                    Weiter prüfen ({draftsLeft})
                  </PrimaryButton>
                ))}
              <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
                Später
              </QuietButton>
            </>
          ) : (
            <FinalButtons nothingLeft={nothingLeft} onMore={() => void moreCards()} />
          )
        )}
      </footer>
    </div>
  );
}

function FinalButtons({ nothingLeft, onMore }: { nothingLeft: boolean; onMore: () => void }) {
  return (
    <>
        {nothingLeft && <p className="mb-3 text-center text-sm text-muted">{NOTHING_LEFT_TEXT}</p>}
        <PrimaryButton className="w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
          Fertig für heute
        </PrimaryButton>
        {nothingLeft ? (
          <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'create' })}>
            Karten erstellen
          </QuietButton>
        ) : (
          <SecondaryButton className="mt-2 w-full" onClick={onMore}>
            Extra-Runde starten
          </SecondaryButton>
        )}
    </>
  );
}

/**
 * Cards missed in this session that keep slipping: one quiet line, the list on tap.
 * Live – a card edited (or kept with „Passt so“) in the meantime drops out.
 */
function Slipping({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  const cards = useLiveQuery(async () => {
    const missed = (await db.cards.bulkGet(ids)).filter((c) => !!c);
    const slips = await slippingOf(missed);
    return missed.filter((c) => slips.has(c.id));
  }, [ids.join()]);
  if (!cards || cards.length === 0) return null;
  return (
    <div className="mt-8">
      <Disclosure open={open} onToggle={() => setOpen((o) => !o)}>
        {cards.length === 1 ? '1 Karte hakt immer wieder' : `${cards.length} Karten haken immer wieder`}
      </Disclosure>
      {open && (
        <div className="fade-in">
          <p className="mt-2 text-sm text-muted">Umformulieren hilft meist mehr als wiederholen.</p>
          <ul className="mt-2 divide-y divide-line">
            {cards.map((c) => (
              <li key={c.id}>
                <Link to={{ name: 'cardEdit', id: c.id }} className="flex min-h-12 items-center py-3">
                  {plainPreview(c.front, 90)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Wenn-dann-Plan, offered once – right after a session, when learning just felt good.
 * Shown once, then only in the settings.
 */
function AskCue() {
  const [state, setState] = useState<'hidden' | 'ask' | string>('hidden');
  useEffect(() => {
    let alive = true;
    void getSettings().then((s) => {
      if (!alive || !shouldAskForCue(s)) return;
      setState('ask');
      void updateSettings({ studyCueAsked: true });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (state === 'hidden') return null;
  return (
    <section className="fade-in mt-10" aria-labelledby="cue-title">
      <h2 id="cue-title" className="text-sm text-muted">
        Wann willst du lernen?
      </h2>
      {state === 'ask' ? (
        <div className="mt-3">
          <CuePicker
            onPick={(cue) => {
              if (!cue) return;
              void updateSettings({ studyCue: cue });
              setState(cue);
            }}
          />
          <p className="mt-2 text-sm text-muted">Steht dann als Erinnerung auf der Startseite.</p>
        </div>
      ) : (
        <p className="fade-in value mt-1">{planLine(state)}</p>
      )}
    </section>
  );
}
