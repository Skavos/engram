import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { plainPreview } from '../markdown';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { extraQueue, loadDayContext, nextCheckedRound, nextGoalBlock, roundLeft, todaysGoal, tomorrowPreview, weekNow, type CheckedRound, type DayGoal as Goal, type PlanOption, type RoundInfo, type Week } from '../plan';
import { checkedLabel, doneTitle, roundLabel, tomorrowLabel } from '../labels';
import { getEnding, setEnding, takeBack } from '../lastStep';
import { pauseRound, restOfRound, setRest } from '../paused';
import { blend, navigate } from '../router';
import { closedToday, noteClosed } from '../closedDay';
import { getLastSummary } from '../sessionStore';
import { CurveAxis, Curves, RISE_MS } from '../components/Curves';
import { DayGoal } from '../components/DayGoal';
import { CloseBox } from '../components/CloseBox';
import { WeekLine } from '../components/WeekDots';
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
  const [rest] = useState(restOfRound);
  const [nothingLeft, setNothingLeft] = useState(false);
  const [nextBlock, setNextBlock] = useState<PlanOption | null | undefined>(undefined);
  /** Cards still open if a round through the whole deck was interrupted. */
  const [left, setLeft] = useState<RoundInfo | null>(null);
  const [checked, setChecked] = useState<CheckedRound | null>(null);
  const [closing, setClosing] = useState(false);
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
  // What was achieved is big; a value that did not rise stands there just as well, but does not shout.
  const rose = summary.after !== null && (summary.before === null || Math.round(summary.after * 100) >= Math.round(summary.before * 100));

  const reopen = async () => {
    const e = getEnding();
    setEnding(null);
    setEndingShown(null);
    setRest(null);
    if (!e || !(await takeBack(e.step))) return;
    const { round, card, ms, suspended } = e.step;
    pauseRound({ route: e.route, round, card: { id: card.id, revealed: !suspended, ms } });
    navigate(e.route, { replace: true });
  };

  /** The rest of a round that was ended early: the same cards, the missed ones included. */
  const goOn = () => {
    const r = restOfRound();
    // The learning day changed meanwhile: today has a plan of its own.
    if (!r) return navigate({ name: 'home' }, { replace: true });
    setRest(null);
    pauseRound(r);
    navigate(r.route, { replace: true });
  };

  const home = () => navigate({ name: 'home' }, { replace: true });
  /** The day's plan is done: the box closes over what was learned today, then the start page. */
  const finishDay = () => {
    if (!goal?.reached || !week?.learnedToday.length || closedToday() || matchMedia('(prefers-reduced-motion: reduce)').matches) return home();
    noteClosed();
    blend(() => setClosing(true));
  };
  // One after the other: the lines rise, then the day fills by this round, then the week.
  const fills = summary.curvesAfter.length > 0 ? RISE_MS : 200;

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
            {doneTitle(summary)}
          </h1>
          <p className="mt-2 text-muted">
            {summary.answered === 0 ? 'Keine Karte beantwortet.' : (
              <>{summary.answered} {summary.answered === 1 ? 'Karte' : 'Karten'} in {summary.minutes ? `etwa ${summary.minutes} Min.` : 'unter einer Minute.'}</>
            )}
          </p>
          {summary.after !== null && (
            <dl className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <dt className="min-w-[min(100%,8rem)] flex-1 text-sm text-muted">
                {summary.metricLabel}
                {[summary.metricNote, summary.before !== null && pct(summary.before) !== pct(summary.after) && `vorher ${pct(summary.before)}`]
                  .filter(Boolean)
                  .map((x) => `, ${x}`)}
              </dt>
              <dd className={rose ? 'hero' : 'value'}>
                <Rising from={summary.before} to={summary.after} />
              </dd>
            </dl>
          )}
          {summary.curvesAfter.length > 0 && (
            <>
              <Curves rise before={summary.curvesBefore} curves={summary.curvesAfter} className="mt-4 h-28 short:h-20" />
              <CurveAxis end={summary.curveEnd} />
              {summary.curvesBefore.length > 0 && <p className="text-sm text-muted">Gepunktet: vor dieser Runde</p>}
            </>
          )}
        </Slab>

        {/* Where to stop: how much of today's recommendation is left. Keeps its place while it loads. */}
        <div className="mt-6 min-h-20">{goal && <DayGoal className="fade-in" goal={goal} added={{ tone: summary.tone, delay: fills }} />}</div>

        {/* The deck still open stands on the button below. */}
        <div className="mt-4 min-h-10">{week && <WeekLine className="fade-in" week={week} delay={fills + 500} today={{ ...week.today, open: undefined }} />}</div>
        {tomorrow && !nextBlock && !rest && (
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
              big
              className="w-full"
              onClick={() => navigate({ name: 'sprint', deckId: summary.deckId, kind: 'all', topic: summary.topic }, { replace: true })}
            >
              {roundLabel(left)}
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
              Später weiter
            </QuietButton>
          </>
        ) : rest && summary.kind !== 'all' ? (
          <>
            <PrimaryButton big className="w-full" onClick={goOn}>
              Weiter ({rest.minutes} Min.)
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
                big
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
                <PrimaryButton big className="w-full" onClick={() => navigate({ name: 'sprint', deckId: checked.deck.id, kind: 'fresh' }, { replace: true })}>
                  {checkedLabel(checked)}
                </PrimaryButton>
              )}
              {draftsLeft > 0 &&
                (checked ? (
                  <SecondaryButton className="mt-2 w-full" onClick={() => navigate({ name: 'review' }, { replace: true })}>
                    Weiter prüfen ({draftsLeft})
                  </SecondaryButton>
                ) : (
                  <PrimaryButton big className="w-full" onClick={() => navigate({ name: 'review' }, { replace: true })}>
                    Weiter prüfen ({draftsLeft})
                  </PrimaryButton>
                ))}
              <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
                Später
              </QuietButton>
            </>
          ) : (
            <FinalButtons nothingLeft={nothingLeft} onDone={finishDay} onMore={() => void moreCards()} />
          )
        )}
      </footer>
      {closing && <CloseBox decks={week?.learnedToday ?? []} onClosed={home} />}
    </div>
  );
}

function FinalButtons({ nothingLeft, onDone, onMore }: { nothingLeft: boolean; onDone: () => void; onMore: () => void }) {
  return (
    <>
        {nothingLeft && <p className="mb-3 text-center text-sm text-muted">{NOTHING_LEFT_TEXT}</p>}
        <PrimaryButton big className="w-full" onClick={onDone}>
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
