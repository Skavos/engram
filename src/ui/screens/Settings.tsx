import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, updateSettings } from '../../db/repo';
import { restoreBackup } from '../../db/backup';
import { saveBackup } from '../backupFile';
import { dailyGoal, DAILY_MINUTES_MAX, DAILY_MINUTES_MIN } from '../../core/goal';
import { followAdvice } from '../../core/advice';
import { comingMinutes, noteMinutes, setsItself } from '../amount';
import { Chip, Disclosure, Header, Page, QuietButton, Row, SecondaryButton, Segmented, Slab } from '../components/ui';
import { calendarDaysBetween } from '../../core/time';
import { cloudText, cloudWhen } from '../../core/cloud';
import { useCloud } from '../cloudSync';
import { getTheme, setTheme, type ThemeChoice } from '../theme';
import { isPersisted, requestPersistence } from '../storage';
import { GeminiSettings } from '../components/GeminiSettings';
import { memoryStatus, MemoryParams } from '../components/MemoryParams';
import { Balance } from '../components/Balance';
import { planMoments } from '../../core/habit';
import { CuePicker } from '../components/CuePicker';
import type { Route } from '../router';
import { advisedLabel } from '../labels';
import { useReturns } from '../returns';
import { examForecasts, loadDayContext, timeAdvice, type ExamForecast, type DayContext, type TimeAdvice } from '../plan';

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

const ELSE_LABEL = 'Und sonst, zum Beispiel in den Ferien';
const THEME_LABEL: Record<ThemeChoice, string> = { system: 'Automatisch', light: 'Hell', dark: 'Dunkel' };

function ago(then: Date): string {
  const days = calendarDaysBetween(new Date(then), new Date());
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  return days < 60 ? `vor ${days} Tagen` : dateFmt.format(then);
}

export function Settings({ route }: { route: Route }) {
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme);
  const [advanced, setAdvanced] = useState(false);
  /** One row open at a time, so the page stays short. */
  const [open, setOpen] = useState<string | null>(null);
  const settings = useLiveQuery(() => getSettings());
  const cloud = useCloud();
  const returns = useReturns();
  const [minutes, setMinutes] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [base, setBase] = useState<DayContext | null>(null);
  const [forecasts, setForecasts] = useState<ExamForecast[] | null>(null);
  const [advice, setAdvice] = useState<TimeAdvice | null>(null);

  useEffect(() => {
    let alive = true;
    void isPersisted().then(setPersisted);
    void loadDayContext().then((ctx) => alive && setBase(ctx));
    return () => { alive = false; };
  }, [returns]);

  // Worked out once: it does not depend on where the slider stands.
  useEffect(() => {
    if (!base) return;
    const stop = new AbortController();
    void timeAdvice(base, stop.signal).then((a) => !stop.signal.aborted && setAdvice(a));
    return () => stop.abort();
  }, [base]);

  // A stale comparison must never appear under a newly selected number of minutes.
  useEffect(() => {
    setForecasts(null);
    if (!base || minutes === null) return;
    const controller = new AbortController();
    const t = window.setTimeout(async () => {
      const results = await examForecasts(base, minutes, controller.signal);
      if (!controller.signal.aborted) setForecasts(results);
    }, 180);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [base, minutes]);
  useEffect(() => {
    if (settings && minutes === null) setMinutes(settings.dailyMinutes);
  }, [settings, minutes]);

  if (!settings || minutes === null || !base) return <Page route={route}>{null}</Page>;

  const doExport = async () => {
    const r = await saveBackup().catch((e: unknown) => console.error(e));
    if (!r) setMessage('Die Sicherung hat nicht geklappt. Bitte nochmal versuchen.');
    if (r === 'shared') setMessage('Sicherung gespeichert.');
    if (r === 'downloaded') setMessage('Sicherung in „Downloads“ gespeichert. Am besten noch an einen zweiten Ort legen.');
  };

  const doImport = async (file: File) => {
    const text = await file.text();
    const counts = await Promise.all([db.cards.count(), db.decks.count()]);
    const hasData = counts[0] + counts[1] > 0;
    if (hasData && !window.confirm('Die Sicherung ersetzt alle aktuellen Fächer, Karten und den Verlauf. Fortfahren?')) return;
    const r = await restoreBackup(text).catch((e: unknown) => {
      console.error(e);
      return { ok: false as const, error: 'Das hat nicht geklappt, es wurde nichts geändert.' };
    });
    setMessage(r.ok ? `Sicherung geladen: ${r.decks} ${r.decks === 1 ? 'Fach' : 'Fächer'}, ${r.cards} ${r.cards === 1 ? 'Karte' : 'Karten'}.` : r.error);
  };

  const itself = setsItself(settings) && minutes === settings.dailyMinutes;
  const coming = comingMinutes(settings);
  /** Chosen by hand: from now on the minutes stay as they are. */
  const keep = () => minutes !== settings.dailyMinutes && void updateSettings({ dailyMinutes: minutes, autoMinutes: false });

  const row = (id: string) => ({ open: open === id, onToggle: () => setOpen((o) => (o === id ? null : id)) });

  return (
    <Page route={route}>
      <Slab className="pb-6">
        <Header title="Einstellungen" back={{ name: 'home' }} />
        <label htmlFor="minutes" className="mt-4 block">
          <span className="text-sm text-muted">Lernzeit pro Tag</span>
          <span className="headline block">{minutes} Minuten</span>
        </label>
        <input
          id="minutes"
          type="range"
          min={DAILY_MINUTES_MIN}
          max={DAILY_MINUTES_MAX}
          step={5}
          value={minutes}
          aria-valuetext={`${minutes} Minuten`}
          onChange={(e) => setMinutes(Number(e.target.value))}
          onPointerUp={keep}
          onKeyUp={keep}
          onBlur={keep}
          className="slider mt-3"
        />
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted">
            Etwa {dailyGoal(minutes, base.cpm)} Antworten{coming !== settings.dailyMinutes && `, ab morgen ${coming} Min.`}
          </p>
          <Chip
            className={itself ? '' : '!border-line-strong'}
            active={itself}
            onClick={() => {
              if (itself) return;
              const needed = followAdvice(minutes, advice?.minutes ?? null);
              setMinutes(needed);
              noteMinutes({ ...settings, dailyMinutes: needed }, null);
              void updateSettings({ dailyMinutes: needed, autoMinutes: true });
            }}
          >
            So viel wie nötig
          </Chip>
        </div>
        {forecasts && forecasts.length > 0 && (
          <div className="mt-6" aria-live="polite">
            <p className="text-sm text-muted">Zum Klausurtermin geschätzt bei 5 Lerntagen pro Woche</p>
            {forecasts.map((f) => {
              const more = advisedLabel(minutes, f.withPlan, advice ? { minutes: advice.minutes, recall: advice.byDeck[f.deck.id] ?? 0 } : undefined);
              return (
                <div key={f.deck.id} className="mt-3 flex flex-wrap items-start justify-between gap-x-4">
                  <span className="min-w-0">
                    <span className="value block break-words">{f.deck.name}</span>
                    <span className="block text-sm text-muted">{f.days === 0 ? 'heute' : f.days === 1 ? 'morgen' : `in ${f.days} Tagen`}</span>
                  </span>
                  <span className="ml-auto text-right">
                    <span className="value block">{Math.round(f.withPlan * 100)} %</span>
                    <span className="block text-sm text-muted">ohne Lernen {Math.round(f.withoutReview * 100)} %</span>
                  </span>
                  {more && <span className="w-full text-sm text-muted">{more}</span>}
                </div>
              );
            })}
          </div>
        )}
      </Slab>

      <div className="mt-2">
        <Row name="Sicherung" value={cloud.at ? `Nextcloud, ${cloudWhen(cloud.at)}` : settings.lastBackupAt ? ago(settings.lastBackupAt) : 'noch keine'} {...row('backup')}>
          <p className="text-sm text-muted">
            {cloudText(
              cloud,
              'Recall',
              persisted === false
                ? 'Alles liegt nur auf diesem Handy. Bei Platzmangel könnte der Browser es löschen.'
                : persisted
                  ? 'Alles liegt nur auf diesem Handy, dort dauerhaft gespeichert.'
                  : 'Alles liegt nur auf diesem Handy.',
            )}
          </p>
          <SecondaryButton className="mt-4 w-full" onClick={() => void doExport()}>
            Sicherung speichern
          </SecondaryButton>
          <div className="mt-1 flex flex-wrap gap-x-6">
            <QuietButton className="!px-0 !text-sm" onClick={() => fileRef.current?.click()}>
              Sicherung laden
            </QuietButton>
            {persisted === false && (
              <QuietButton className="!px-0 !text-sm" onClick={() => void requestPersistence().then(setPersisted)}>
                Dauerhaft speichern
              </QuietButton>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json,text/plain,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
              e.target.value = '';
            }}
          />
          <p role="status" className={message ? 'mt-2' : ''}>
            {message}
          </p>
        </Row>

        <Row name="Wann du lernst" value={settings.studyCue ? planMoments(settings.studyCue, settings.studyCueElse) : 'offen'} {...row('cue')}>
          <CuePicker
            value={settings.studyCue}
            onPick={(cue) => void updateSettings({ studyCue: cue, studyCueAsked: true })}
          />
          {settings.studyCue && (
            <div className="fade-in mt-6">
              <p className="mb-2 text-sm text-muted">{ELSE_LABEL}</p>
              <CuePicker
                label={ELSE_LABEL}
                not={settings.studyCue}
                value={settings.studyCueElse === settings.studyCue ? undefined : settings.studyCueElse}
                onPick={(cue) => void updateSettings({ studyCueElse: cue })}
              />
            </div>
          )}
        </Row>

        <Row name="Darstellung" value={THEME_LABEL[theme]} {...row('theme')}>
          <Segmented
            label="Darstellung"
            value={theme}
            onChange={(t) => {
              setTheme(t);
              setThemeState(t);
            }}
            options={(Object.keys(THEME_LABEL) as ThemeChoice[]).map((value) => ({ value, label: THEME_LABEL[value] }))}
          />
        </Row>

        <Row name="Gemini" value={settings.geminiApiKey ? 'eingerichtet' : 'aus'} {...row('gemini')}>
          <GeminiSettings settings={settings} />
        </Row>
      </div>

      <Disclosure className="mt-4" open={advanced} onToggle={() => setAdvanced((o) => !o)}>
        Erweitert
      </Disclosure>
      {advanced && (
        <div className="fade-in">
          <Row name="Bewertung" value={settings.fineGrades ? 'mit Abstufung' : 'zwei Knöpfe'} {...row('grades')}>
            <Segmented
              label="Bewertung"
              value={settings.fineGrades ? 'fine' : 'simple'}
              onChange={(v) => void updateSettings({ fineGrades: v === 'fine' })}
              options={[
                { value: 'simple', label: 'Zwei Knöpfe' },
                { value: 'fine', label: 'Mit Abstufung' },
              ]}
            />
            <p className="mt-2 text-sm text-muted">Mit Abstufung kommen „Mühsam gewusst“ und „Sofort gewusst“ dazu.</p>
          </Row>
          <Row name="Lernbilanz" value="letzte 4 Wochen" {...row('balance')}>
            <Balance dailyMinutes={settings.dailyMinutes} />
          </Row>
          <Row name="Gedächtnis" value={memoryStatus(settings)} {...row('memory')}>
            <MemoryParams settings={settings} />
          </Row>
        </div>
      )}

      <p className="mt-6 text-sm text-muted">Recall {__APP_VERSION__}</p>
    </Page>
  );
}
