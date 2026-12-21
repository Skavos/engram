import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, recentDurations, updateSettings } from '../../db/repo';
import { restoreBackup } from '../../db/backup';
import { saveBackup } from '../backupFile';
import { cardsPerMinute, dailyGoal, DAILY_MINUTES_MAX, DAILY_MINUTES_MIN } from '../../core/goal';
import { Disclosure, Header, Notice, Page, QuietButton, SecondaryButton, Segmented } from '../components/ui';
import { getTheme, setTheme, type ThemeChoice } from '../theme';
import { isPersisted, requestPersistence } from '../storage';
import { GeminiSettings } from '../components/GeminiSettings';
import { MemoryParams } from '../components/MemoryParams';
import { Balance } from '../components/Balance';
import { CuePicker } from '../components/CuePicker';
import type { Route } from '../router';
import { examForecasts, loadDayContext, type ExamForecast, type ForecastBase } from '../plan';

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

export function Settings({ route }: { route: Route }) {
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme);
  const [advanced, setAdvanced] = useState(false);
  const settings = useLiveQuery(() => getSettings());
  const [cpm, setCpm] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [base, setBase] = useState<ForecastBase | null>(null);
  const [forecasts, setForecasts] = useState<ExamForecast[] | null>(null);

  useEffect(() => {
    void recentDurations().then((d) => setCpm(cardsPerMinute(d)));
    void isPersisted().then(setPersisted);
    void loadDayContext().then((ctx) => setBase({ ctx }));
  }, []);

  // Live forecast – recomputed shortly after the slider settles.
  useEffect(() => {
    if (!base || minutes === null) return;
    const t = window.setTimeout(() => setForecasts(examForecasts(base, minutes)), 120);
    return () => window.clearTimeout(t);
  }, [base, minutes]);
  useEffect(() => {
    if (settings && minutes === null) setMinutes(settings.dailyMinutes);
  }, [settings, minutes]);

  if (!settings || minutes === null || cpm === null) return <Page route={route}>{null}</Page>;

  const doExport = async (download?: boolean) => {
    const r = await saveBackup({ download });
    if (r === 'shared') setMessage('Backup gesichert ✓');
    if (r === 'downloaded') setMessage('Backup in „Downloads“ gespeichert. Am besten noch an einen zweiten Ort legen.');
  };

  const doImport = async (file: File) => {
    const text = await file.text();
    const counts = await Promise.all([db.cards.count(), db.decks.count()]);
    const hasData = counts[0] + counts[1] > 0;
    if (hasData && !window.confirm('Das Backup ersetzt alle aktuellen Fächer, Karten und den Verlauf. Fortfahren?')) return;
    const r = await restoreBackup(text);
    setMessage(r.ok ? `Backup eingespielt: ${r.decks} Fächer, ${r.cards} Karten.` : r.error);
  };

  return (
    <Page route={route}>
      <Header title="Einstellungen" />

      <section className="mt-4 rounded-2xl border border-line bg-surface p-6">
        <label htmlFor="minutes" className="flex items-baseline justify-between">
          <span className="font-medium">Lernzeit pro Tag</span>
          <span className="font-read text-xl">{minutes} Min.</span>
        </label>
        <input
          id="minutes"
          type="range"
          min={DAILY_MINUTES_MIN}
          max={DAILY_MINUTES_MAX}
          step={5}
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          onPointerUp={() => void updateSettings({ dailyMinutes: minutes })}
          onKeyUp={() => void updateSettings({ dailyMinutes: minutes })}
          onBlur={() => void updateSettings({ dailyMinutes: minutes })}
          className="mt-4 h-12 w-full accent-[var(--accent)]"
        />
        <p className="text-sm text-muted">
          ≈ {dailyGoal(minutes, cpm)} Karten am Tag. Mehr geht immer.
        </p>
        {forecasts && forecasts.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-line pt-4" aria-live="polite">
            <p className="text-sm text-faint">Am Klausurtag abrufbar – bei 5 Lerntagen pro Woche</p>
            {forecasts.map((f) => (
              <div key={f.deck.id} className="flex items-baseline justify-between gap-4">
                <span className="text-sm">
                  {f.deck.name}
                  <span className="text-faint"> · {f.days === 0 ? 'heute' : f.days === 1 ? 'morgen' : `in ${f.days} Tagen`}</span>
                </span>
                <span className="text-right">
                  <span className="font-read text-lg">≈ {Math.round(f.withPlan * 100)} %</span>
                  <span className="block text-xs text-faint">ohne Lernen {Math.round(f.withoutReview * 100)} %</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-medium">Dein Lernmoment</h2>
        <p className="mt-1 text-sm text-muted">Ein fester Moment macht das Anfangen leichter – dein Plan, keine Erinnerung.</p>
        <div className="mt-3">
          <CuePicker
            value={settings.studyCue}
            onPick={(cue) => void updateSettings({ studyCue: cue, studyCueAsked: true })}
          />
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-medium">Darstellung</h2>
        <Segmented
          className="mt-3"
          label="Darstellung"
          value={theme}
          onChange={(t) => {
            setTheme(t);
            setThemeState(t);
          }}
          options={[
            { value: 'system', label: 'Automatisch' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-medium">Backup</h2>
        <p className="mt-1 text-sm text-muted">
          Alles liegt nur auf diesem Gerät. Sichere es ab und zu, am besten in Google Drive.
        </p>
        <p className="mt-2 text-sm text-faint">
          Letztes Backup: {settings.lastBackupAt ? dateFmt.format(settings.lastBackupAt) : 'noch keins'}
        </p>
        <div className="mt-4 grid gap-2">
          <SecondaryButton onClick={() => void doExport()}>Backup sichern</SecondaryButton>
          <SecondaryButton onClick={() => fileRef.current?.click()}>Backup einspielen</SecondaryButton>
          {typeof navigator.canShare === 'function' && (
            <QuietButton onClick={() => void doExport(true)}>Nur aufs Handy laden</QuietButton>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
              e.target.value = '';
            }}
          />
        </div>
        {message && (
          <div className="mt-4" role="status">
            <Notice>{message}</Notice>
          </div>
        )}
      </section>

      <GeminiSettings settings={settings} />

      <section className="mt-6 rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-medium">Speicher</h2>
        <p className="mt-1 text-sm text-muted">
          {persisted === null
            ? 'Dieser Browser meldet keinen Speicher-Status.'
            : persisted
              ? 'Dauerhaft gespeichert ✓'
              : 'Noch nicht dauerhaft – bei Platzmangel könnte der Browser Daten löschen.'}
        </p>
        {persisted === false && (
          <SecondaryButton className="mt-4 w-full" onClick={() => void requestPersistence().then(setPersisted)}>
            Dauerhaft speichern anfragen
          </SecondaryButton>
        )}
      </section>

      <section className="mt-6 px-2">
        <Disclosure open={advanced} onToggle={() => setAdvanced((o) => !o)}>
          Erweitert
        </Disclosure>
        {advanced && (
          <div className="fade-in">
            <div className="mt-3">
              <h3 className="text-sm font-medium text-muted">Bewertung</h3>
              <Segmented
                className="mt-2"
                label="Bewertung"
                value={settings.fineGrades ? 'fine' : 'simple'}
                onChange={(v) => void updateSettings({ fineGrades: v === 'fine' })}
                options={[
                  { value: 'simple', label: 'Zwei Knöpfe' },
                  { value: 'fine', label: 'Mit Abstufung' },
                ]}
              />
              <p className="mt-1 text-xs text-faint">Mit Abstufung kommen „Mühsam gewusst“ und „Sofort gewusst“ dazu.</p>
            </div>
            <div className="mt-6" />
            <Balance dailyMinutes={settings.dailyMinutes} />
            <div className="mt-6" />
            <MemoryParams settings={settings} />
          </div>
        )}
      </section>

      <p className="mt-8 text-center text-xs text-faint">Recall {__APP_VERSION__}</p>
    </Page>
  );
}
