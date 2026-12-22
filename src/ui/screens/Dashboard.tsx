import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { REENTRY_HINT } from '../../core/reentry';
import { planLine } from '../../core/habit';
import { WEEK_TARGET_DAYS } from '../../core/stats';
import { inFinalSprint, loadDashboard, nextExamForecast, type DashboardPlan } from '../plan';
import { sayFailed } from '../components/Failed';
import { useReturns } from '../returns';
import type { Forecast } from '../../core/forecast';
import { BATCH } from '../../core/checking';
import { checkLabel, decksToday, durationText, forecastLabel, mixLabel, roundLabel } from '../labels';
import { navigate, type Route } from '../router';
import { Link, Notice, noticeAction, Page, PrimaryButton, QuietButton, SecondaryButton, SettingsLink } from '../components/ui';
import { examUnasked } from '../components/ExamRow';
import { CardBox } from '../components/CardBox';
import { CurveAxis, Curves } from '../components/Curves';
import { exampleCurve } from '../../core/curves';
import { toneOf, TONES } from '../../core/tones';
import { DayGoal } from '../components/DayGoal';
import { WeekDots } from '../components/WeekDots';
import { saveBackup } from '../backupFile';

/** Decks visible behind the deck in front; the same decks stay in view when „Prüfen“ is in front. */
const MAX_BEHIND = 2;

/** Stands for the pile to check among the deck ids. */
const PILE = 'pile';

export function Dashboard({ route }: { route: Route }) {
  // Re-run whenever data changes (live) – but the plan itself is computed in plan.ts.
  const version = useLiveQuery(async () => {
    const [c, l, d, s, decks] = await Promise.all([db.cards.count(), db.reviewLogs.count(), db.drafts.count(), db.settings.get('settings'), db.decks.toArray()]);
    return `${c}:${l}:${d}:${s?.dailyMinutes}:${s?.lastBackupAt?.getTime()}:${s?.studyCue}:${decks.map((x) => [x.name, x.tone, x.examDate, x.examStatus].join()).join(';')}`;
  });
  const returns = useReturns();
  const [plan, setPlan] = useState<DashboardPlan | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const chosen = plan?.options.find((o) => o.deck.id === pick) ?? plan?.options[0];
  const examDeckId = chosen && plan?.outlook[chosen.deck.id]?.hasExam ? chosen.deck.id : undefined;

  // The exam forecast is a simulation: computed after the screen is up, never in the way.
  useEffect(() => {
    setForecast(null);
    if (!examDeckId) return;
    let alive = true;
    const t = window.setTimeout(() => void nextExamForecast(examDeckId).then((v) => alive && setForecast(v)), 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [examDeckId, version]);

  useEffect(() => {
    let alive = true;
    loadDashboard()
      .then((p) => alive && setPlan(p))
      .catch((e: unknown) => setPlan(() => { throw e; })); // to SafetyNet, not an empty page
    return () => {
      alive = false;
    };
  }, [version, returns]);

  // Warm the sprint chunk so the first card appears instantly.
  useEffect(() => {
    const id = window.setTimeout(() => void import('./Sprint'), 300);
    return () => window.clearTimeout(id);
  }, []);

  if (!plan) return <Page route={route}>{null}</Page>;

  const front = chosen && plan.outlook[chosen.deck.id];
  // Checking takes turns with learning: right behind today's deck, and in front once the goal is
  // reached – then nothing helps more. Shortly before an exam learning keeps the front.
  const hasPile = plan.pendingDrafts > 0;
  const pileFront = hasPile && (pick === PILE || !chosen || (pick === null && plan.goalReached && !plan.finalSprint));
  const others = plan.options.filter((o) => pileFront || o !== chosen);
  const behind = showAll ? others : others.slice(0, pileFront ? MAX_BEHIND + 1 : MAX_BEHIND);


  return (
    <Page route={route} tone={chosen && !pileFront ? toneOf(chosen.deck) : undefined} fill>
      <div className="pt-10 short:pt-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="headline">{plan.goalReached && plan.hasCards ? 'Heute geschafft.' : 'Heute'}</h1>
          <SettingsLink />
        </div>
        {plan.reentry ? (
          <p className="mt-3 text-muted">{REENTRY_HINT}</p>
        ) : (
          plan.studyCue && !plan.goalReached && <p className="mt-3 text-muted">{planLine(plan.studyCue)}</p>
        )}
        {plan.hasCards && !plan.reentry && <DayGoal className="mt-4" goal={plan.goal} />}
        {plan.hasCards && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted short:hidden">
            <WeekDots week={plan.week} />
            <div className="min-w-40 flex-1">
              <p>
                {plan.week.count} von {WEEK_TARGET_DAYS} Tagen diese Woche
              </p>
              {decksToday(plan.week.today) && <p>{decksToday(plan.week.today)}</p>}
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {plan.backupHint && (
          <Notice
            action={
              <button type="button" onClick={() => void saveBackup().catch(() => sayFailed())} className={noticeAction}>
                Sicherung speichern
              </button>
            }
          >
            {plan.backupHint === 'old' ? 'Seit einer Woche keine Sicherung.' : 'Deine Karten liegen nur auf diesem Handy.'}
          </Notice>
        )}
        {/* Asked once per deck, and only when nothing else is waiting here. */}
        {!plan.backupHint && !pileFront && chosen && examUnasked(chosen.deck) && (
          <Notice
            action={
              <Link to={{ name: 'deck', id: chosen.deck.id }} className={noticeAction}>
                Eintragen
              </Link>
            }
          >
            Wann ist die Klausur in {chosen.deck.name}?
          </Notice>
        )}
        {others.length > behind.length && (
          <QuietButton className="self-start !px-0 !text-sm" onClick={() => setShowAll(true)}>
            Alle {plan.options.length} Fächer zeigen
          </QuietButton>
        )}
      </div>

      <div className="min-h-6 flex-1" />

      {/* The card box: tap a tab to bring that deck to the front. */}
      <div className="-mx-6">
        <CardBox
          dividers={[
            ...behind.map((o) => ({
              key: o.deck.id,
              tone: toneOf(o.deck),
              name: o.deck.name,
              head: (content: ReactNode, cls: string) => (
                <button type="button" className={cls} aria-label={`${o.deck.name} nach vorn holen`} onClick={() => setPick(o.deck.id)}>
                  {content}
                </button>
              ),
            })),
            ...(hasPile && !pileFront
              ? [
                  {
                    key: PILE,
                    tone: 'paper' as const,
                    name: 'Prüfen',
                    head: (content: ReactNode, cls: string) => (
                      <button type="button" className={cls} aria-label="Prüfen nach vorn holen" onClick={() => setPick(PILE)}>
                        {content}
                      </button>
                    ),
                  },
                ]
              : []),
            {
              key: 'front',
              tone: pileFront ? 'paper' : chosen ? toneOf(chosen.deck) : TONES[0],
              name: pileFront ? 'Prüfen' : (chosen?.deck.name ?? 'Recall'),
              head: (content: ReactNode, cls: string) => <h2 className={cls}>{content}</h2>,
            },
          ]}
          front={
            <div className="px-6 pb-6">
              {pileFront ? (
                <Pile plan={plan} />
              ) : !plan.hasCards ? (
                <EmptyStart />
              ) : chosen && front ? (
                <>
                  {front.curves.length > 0 && (
                    <div className="-mx-6 mt-2">
                      <Curves curves={front.curves} className="h-[clamp(4rem,calc(100dvh-44rem),9rem)]" />
                    </div>
                  )}
                  {/* Always in reach, also with many decks, hints or a small phone. */}
                  <div className="sticky bottom-[calc(68px+1px+var(--edge-nav))] -mx-6 -mb-6 bg-tone px-6 pb-6">
                    {/* In here it is never half covered when the page is a little too long. */}
                    {front.curves.length > 0 && (
                      <div className="short:hidden">
                        <CurveAxis end={front.end} />
                      </div>
                    )}
                    <div className="pt-3" />
                    {/* A round says its minutes on the button, right where they count. */}
                    {chosen.kind === 'all' && (
                      <p className="value">
                        {`${chosen.count} ${chosen.count === 1 ? 'Karte' : 'Karten'}, etwa ${durationText(chosen.minutes)}`}
                      </p>
                    )}
                    <p className="min-h-5 text-sm text-muted">
                      {chosen.kind === 'all' ? (
                        chosen.round?.started ? 'Der Rest deiner Runde.' : 'Müsste alles sitzen. Zur Sicherheit nochmal?'
                      ) : inFinalSprint(chosen.deck, new Date()) ? (
                        'Endspurt: Unsichere Karten kommen heute öfter dran.'
                      ) : plan.withChecked.has(chosen.deck.id) ? (
                        'Deine frisch geprüften Karten sind dabei.'
                      ) : chosen.mix ? (
                        mixLabel(chosen.mix)
                      ) : front.hasExam ? (
                        forecast !== null && <span className="fade-in">{forecastLabel(forecast)}</span>
                      ) : front.secured > 0 ? (
                        `${front.secured} ${front.secured === 1 ? 'Karte' : 'Karten'} sicher gelernt`
                      ) : null}
                    </p>
                    {/* The same button for extra rounds, only the word changes: learning more is as welcome. */}
                    <PrimaryButton
                      big
                      className="mt-4 w-full"
                      onClick={() => navigate({ name: 'sprint', deckId: chosen.deck.id, kind: chosen.kind })}
                    >
                      {chosen.kind === 'goal' ? `Runde starten (${chosen.minutes} Min.)` : chosen.kind === 'all' ? (chosen.round?.started ? 'Weiter durchgehen' : 'Alle durchgehen') : `Extra-Runde starten (${chosen.minutes} Min.)`}
                    </PrimaryButton>
                    {chosen.kind !== 'all' && chosen.round && (
                      <SecondaryButton
                        className="mt-2 w-full"
                        onClick={() => navigate({ name: 'sprint', deckId: chosen.deck.id, kind: 'all' })}
                      >
                        {roundLabel(chosen.round)}
                      </SecondaryButton>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="pt-4">{NOTHING_LEFT_TEXT}</p>
                  <PrimaryButton big className="mt-6 w-full" onClick={() => navigate({ name: 'create' })}>
                    Karten erstellen
                  </PrimaryButton>
                </>
              )}
            </div>
          }
        />
      </div>
    </Page>
  );
}

const listed = (names: string[]) =>
  names.length > 2 ? `Aus ${names.length} Fächern` : names.join(' und ');

/** The front card for „Prüfen“. What was checked is learned with its deck. */
function Pile({ plan }: { plan: DashboardPlan }) {
  const left = plan.pendingDrafts;
  return (
    <div className="pt-4">
      <p className="value">{left === 1 ? '1 Karte' : `${left} Karten`} zum Prüfen</p>
      <p className="min-h-5 text-sm text-muted">{listed(plan.pileDecks)}</p>
      <PrimaryButton big className="mt-4 w-full" onClick={() => navigate({ name: 'review' })}>
        {checkLabel(left, BATCH)}
      </PrimaryButton>
    </div>
  );
}

/** What learning does, before there are own cards: every repetition makes the line flatter. */
const EXAMPLE = [1, 2, 4, 7, 12, 20, 34, 60, 110, 220].map((stability) => exampleCurve(stability));

function EmptyStart() {
  return (
    <>
      <div className="-mx-6 mt-2">
        <Curves curves={EXAMPLE} />
      </div>
      <p className="value mt-6">Jede Linie ist eine Karte.</p>
      <p className="mt-1 text-muted">Sie fällt, wenn du vergisst. Mit jeder Wiederholung wird sie flacher.</p>
      <PrimaryButton big className="mt-6 w-full" onClick={() => navigate({ name: 'create' })}>
        Karten erstellen
      </PrimaryButton>
      <SecondaryButton className="mt-2 w-full" onClick={() => navigate({ name: 'decks' })}>
        Fach anlegen
      </SecondaryButton>
    </>
  );
}
