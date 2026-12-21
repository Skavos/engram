import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { REENTRY_HINT } from '../../core/reentry';
import { planLine } from '../../core/habit';
import { WEEK_TARGET_DAYS } from '../../core/stats';
import { inFinalSprint, loadDashboard, nextExamForecast, type DashboardPlan } from '../plan';
import { navigate, type Route } from '../router';
import { Chip, Link, Notice, Page, PrimaryButton, SecondaryButton } from '../components/ui';
import { examUnasked } from '../components/ExamRow';
import { WeekDots } from '../components/WeekDots';
import { saveBackup } from '../backupFile';

function examText(days: number): string {
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  return `in ${days} Tagen`;
}

export function Dashboard({ route }: { route: Route }) {
  // Re-run whenever data changes (live) – but the plan itself is computed in plan.ts.
  const version = useLiveQuery(async () => {
    const [c, l, d, s] = await Promise.all([db.cards.count(), db.reviewLogs.count(), db.drafts.count(), db.settings.get('settings')]);
    return `${c}:${l}:${d}:${s?.dailyMinutes}:${s?.lastBackupAt?.getTime()}:${s?.studyCue}`;
  });
  const [plan, setPlan] = useState<DashboardPlan | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [forecast, setForecast] = useState<number | null>(null);
  const examDeckId = plan?.nextExam?.deck.id;

  // The exam forecast is a simulation: computed after the screen is up, never in the way.
  useEffect(() => {
    if (!examDeckId) return setForecast(null);
    let alive = true;
    const t = window.setTimeout(() => void nextExamForecast(examDeckId).then((v) => alive && setForecast(v)), 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [examDeckId, version]);

  useEffect(() => {
    let alive = true;
    loadDashboard().then((p) => alive && setPlan(p));
    return () => {
      alive = false;
    };
  }, [version]);

  // Warm the sprint chunk so the first card appears instantly.
  useEffect(() => {
    const id = window.setTimeout(() => void import('./Sprint'), 300);
    return () => window.clearTimeout(id);
  }, []);

  if (!plan) return <Page route={route}>{null}</Page>;

  const chosen = plan.options.find((o) => o.deck.id === pick) ?? plan.options[0];

  return (
    <Page route={route}>
      <div className="flex min-h-[calc(100dvh-8rem-env(safe-area-inset-top))] flex-col">
        <div className="pt-12">
          <h1 className="font-read text-3xl leading-tight">
            {plan.goalReached && plan.hasCards ? 'Heute geschafft ✓' : 'Bereit für heute?'}
          </h1>
          {plan.reentry ? (
            <p className="mt-2 text-muted">{REENTRY_HINT}</p>
          ) : (
            plan.studyCue &&
            !plan.goalReached && <p className="mt-2 text-muted">{planLine(plan.studyCue)}</p>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-end gap-4 pb-4 pt-12">
          {plan.backupHint && (
            <Notice>
              {plan.backupHint === 'old' ? 'Dein letztes Backup ist schon eine Weile her.' : 'Deine Karten liegen nur auf diesem Handy.'}{' '}
              <button
                type="button"
                onClick={() => void saveBackup()}
                className="text-ink underline underline-offset-4"
              >
                Jetzt sichern
              </button>
            </Notice>
          )}
          {plan.pendingDrafts > 0 && (
            <Notice>
              {plan.pendingDrafts === 1 ? '1 importierte Karte wartet' : `${plan.pendingDrafts} importierte Karten warten`} aufs
              Prüfen.{' '}
              <Link to={{ name: 'review' }} className="text-ink underline underline-offset-4">
                Ansehen
              </Link>
            </Notice>
          )}

          {/* Asked once per deck, and only when nothing else is waiting here. */}
          {!plan.backupHint && plan.pendingDrafts === 0 && chosen && examUnasked(chosen.deck) && (
            <Notice>
              Wann ist die Klausur in {chosen.deck.name}?{' '}
              <Link to={{ name: 'deck', id: chosen.deck.id }} className="text-ink underline underline-offset-4">
                Eintragen
              </Link>
            </Notice>
          )}

          <section className="rounded-2xl border border-line bg-surface p-6">
            {!plan.hasCards ? (
              <EmptyStart />
            ) : chosen ? (
              <>
                {plan.options.length > 1 ? (
                  <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Fach wählen">
                    {plan.options.map((o) => (
                      <Chip key={o.deck.id} active={o.deck.id === chosen.deck.id} onClick={() => setPick(o.deck.id)}>
                        {o.deck.name}
                      </Chip>
                    ))}
                  </div>
                ) : (
                  <p className="font-read text-xl break-words hyphens-auto">{chosen.deck.name}</p>
                )}
                <p className="text-sm text-muted">
                  {chosen.kind === 'goal'
                    ? `${chosen.minutes} Min.`
                    : `${chosen.count} ${chosen.count === 1 ? 'Karte' : 'Karten'} · ≈ ${chosen.minutes} Min.`}
                </p>
                {inFinalSprint(chosen.deck, new Date()) && (
                  <p className="mt-3 text-sm text-muted">
                    Endspurt: Unsichere Karten kommen heute öfter dran. Kleine Pausen dazwischen helfen.
                  </p>
                )}
                <PrimaryButton
                  className="mt-6 w-full"
                  onClick={() => navigate({ name: 'sprint', deckId: chosen.deck.id, kind: chosen.kind })}
                >
                  {chosen.kind === 'goal' ? 'Sprint starten' : 'Extra-Runde starten'}
                </PrimaryButton>
              </>
            ) : (
              <>
                <p className="text-muted">{NOTHING_LEFT_TEXT}</p>
                <SecondaryButton className="mt-6 w-full" onClick={() => navigate({ name: 'import' })}>
                  Karten importieren
                </SecondaryButton>
              </>
            )}
          </section>

          <section className="flex items-end justify-between gap-4 px-2 text-sm text-muted">
            <div>
              {plan.nextExam ? (
                <>
                  <p className="text-faint">Nächste Klausur</p>
                  <p className="text-ink">
                    {plan.nextExam.deck.name} · {examText(plan.nextExam.days)}
                  </p>
                  {forecast !== null && (
                    <p className="fade-in mt-0.5 text-faint">
                      Dann abrufbar <span className="font-read text-ink">≈ {Math.round(forecast * 100)} %</span>
                    </p>
                  )}
                </>
              ) : (
                plan.secured > 0 && (
                  <>
                    <p className="text-faint">Sicher gelernt</p>
                    <p className="font-read text-ink">
                      {plan.secured} {plan.secured === 1 ? 'Karte' : 'Karten'}
                    </p>
                  </>
                )
              )}
            </div>
            <div className="text-right">
              <p className="text-faint">Diese Woche</p>
              <div className="mt-1 flex items-center justify-end gap-2">
                <WeekDots days={plan.week.days} future={plan.week.future} />
                <span className="text-ink">
                  {plan.week.count}/{WEEK_TARGET_DAYS}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </Page>
  );
}

function EmptyStart() {
  return (
    <>
      <p className="font-read text-xl">Willkommen bei Recall</p>
      <p className="mt-2 text-muted">Lege ein Fach an und hol dir die ersten Karten – per Import aus deinem Skript oder von Hand.</p>
      <PrimaryButton className="mt-6 w-full" onClick={() => navigate({ name: 'import' })}>
        Karten importieren
      </PrimaryButton>
      <SecondaryButton className="mt-2 w-full" onClick={() => navigate({ name: 'decks' })}>
        Fach anlegen
      </SecondaryButton>
    </>
  );
}

