import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { REENTRY_HINT } from '../../core/reentry';
import { WEEK_TARGET_DAYS } from '../../core/stats';
import { inFinalSprint, loadDashboard, type DashboardPlan } from '../plan';
import { navigate, type Route } from '../router';
import { Link, Notice, Page, PrimaryButton, SecondaryButton } from '../components/ui';
import { WeekDots } from '../components/WeekDots';

function examText(days: number): string {
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  return `in ${days} Tagen`;
}

export function Dashboard({ route }: { route: Route }) {
  // Re-run whenever data changes (live) – but the plan itself is computed in plan.ts.
  const version = useLiveQuery(async () => {
    const [c, l, d, s] = await Promise.all([db.cards.count(), db.reviewLogs.count(), db.drafts.count(), db.settings.get('settings')]);
    return `${c}:${l}:${d}:${s?.dailyMinutes}:${s?.lastBackupAt?.getTime()}`;
  });
  const [plan, setPlan] = useState<DashboardPlan | null>(null);
  const [pick, setPick] = useState<string | null>(null);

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
      <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
        <div className="pt-12">
          <p className="text-sm text-faint">{greeting()}</p>
          <h1 className="mt-1 font-read text-3xl leading-tight">
            {plan.goalReached && plan.hasCards ? 'Heute geschafft ✓' : 'Bereit für heute?'}
          </h1>
          {plan.reentry && <p className="mt-2 text-muted">{REENTRY_HINT}</p>}
        </div>

        <div className="flex flex-1 flex-col justify-end gap-4 pb-4 pt-12">
          {plan.backupHint && (
            <Notice>
              Dein letztes Backup ist schon eine Weile her.{' '}
              <Link to={{ name: 'settings' }} className="text-ink underline underline-offset-4">
                Jetzt sichern
              </Link>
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

          <section className="rounded-3xl bg-surface p-6">
            {!plan.hasCards ? (
              <EmptyStart />
            ) : chosen ? (
              <>
                <p className="text-sm text-muted">{chosen.kind === 'goal' ? 'Nächster Sprint' : 'Wenn du magst'}</p>
                <p className="mt-1 font-read text-xl">{chosen.deck.name}</p>
                <p className="text-sm text-muted">
                  {chosen.kind === 'goal'
                    ? `≈ ${chosen.minutes} Min. · ${chosen.count} ${chosen.count === 1 ? 'Karte' : 'Karten'}`
                    : `${chosen.count} ${chosen.count === 1 ? 'Karte' : 'Karten'} · ≈ ${chosen.minutes} Min.`}
                </p>
                {chosen.kind === 'goal' && plan.goalMinutesLeft > chosen.minutes && (
                  <p className="text-sm text-faint">Heute insgesamt noch ≈ {plan.goalMinutesLeft} Min. – in Blöcken.</p>
                )}
                {inFinalSprint(chosen.deck, new Date()) && (
                  <p className="mt-3 text-sm text-muted">
                    Endspurt vor der Klausur: Unsichere Karten kommen heute öfter dran – mit kleinen Pausen dazwischen
                    wirkt es am besten.
                  </p>
                )}
                <PrimaryButton
                  className="mt-6 w-full"
                  onClick={() => navigate({ name: 'sprint', deckId: chosen.deck.id, kind: chosen.kind })}
                >
                  {chosen.kind === 'goal' ? 'Sprint starten' : `Extra-Runde (${chosen.count} Karten)`}
                </PrimaryButton>
                {plan.options.length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Fach wählen">
                    {plan.options.map((o) => (
                      <button
                        key={o.deck.id}
                        type="button"
                        onClick={() => setPick(o.deck.id)}
                        aria-pressed={o.deck.id === chosen.deck.id}
                        className={`min-h-12 rounded-full px-4 text-sm transition-colors duration-150 ${
                          o.deck.id === chosen.deck.id ? 'bg-accent-soft text-ink' : 'text-faint'
                        }`}
                      >
                        {o.deck.name}
                      </button>
                    ))}
                  </div>
                )}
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
                </>
              ) : (
                <p className="text-faint">Keine Klausur eingetragen</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-faint">Diese Woche</p>
              <div className="mt-1 flex items-center justify-end gap-2">
                <WeekDots days={plan.week.days} />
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
      <p className="font-read text-xl">Willkommen bei Engram</p>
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

function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  return 'Guten Abend';
}
