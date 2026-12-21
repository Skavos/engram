import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, recentDurations, updateSettings } from '../../db/repo';
import { exportBackup, restoreBackup } from '../../db/backup';
import { cardsPerMinute, dailyGoal, DAILY_MINUTES_MAX, DAILY_MINUTES_MIN } from '../../core/goal';
import { dayKey } from '../../core/time';
import { Header, Notice, Page, SecondaryButton } from '../components/ui';
import { isPersisted, requestPersistence } from '../storage';
import type { Route } from '../router';

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

export function Settings({ route }: { route: Route }) {
  const settings = useLiveQuery(() => getSettings());
  const [cpm, setCpm] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void recentDurations().then((d) => setCpm(cardsPerMinute(d)));
    void isPersisted().then(setPersisted);
  }, []);
  useEffect(() => {
    if (settings && minutes === null) setMinutes(settings.dailyMinutes);
  }, [settings, minutes]);

  if (!settings || minutes === null || cpm === null) return <Page route={route}>{null}</Page>;

  const doExport = async () => {
    const json = await exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `engram-backup-${dayKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    await updateSettings({ lastBackupAt: new Date() });
    setMessage('Backup gespeichert. Leg die Datei am besten an einen zweiten Ort (z. B. Cloud-Ordner).');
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

      <section className="mt-4 rounded-3xl bg-surface p-6">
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
          Tagesziel ≈ {dailyGoal(minutes, cpm)} Karten (bei ≈ {cpm.toFixed(1).replace('.', ',')} Karten pro Minute). Mehr
          geht immer – als Extra-Runde.
        </p>
      </section>

      <section className="mt-6 rounded-3xl bg-surface p-6">
        <h2 className="font-medium">Backup</h2>
        <p className="mt-1 text-sm text-muted">
          Engram speichert alles nur auf diesem Gerät. Ein Backup sichert Fächer, Karten und Verlauf als Datei.
        </p>
        <p className="mt-2 text-sm text-faint">
          Letztes Backup: {settings.lastBackupAt ? dateFmt.format(settings.lastBackupAt) : 'noch keins'}
        </p>
        <div className="mt-4 grid gap-2">
          <SecondaryButton onClick={() => void doExport()}>Backup exportieren</SecondaryButton>
          <SecondaryButton onClick={() => fileRef.current?.click()}>Backup einspielen</SecondaryButton>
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

      <section className="mt-6 rounded-3xl bg-surface p-6">
        <h2 className="font-medium">Speicher</h2>
        <p className="mt-1 text-sm text-muted">
          {persisted === null
            ? 'Dieser Browser meldet keinen Speicher-Status.'
            : persisted
              ? 'Dauerhaft gespeichert ✓ – der Browser löscht deine Daten nicht von sich aus.'
              : 'Noch nicht dauerhaft: Bei Platzmangel dürfte der Browser Daten entfernen. Installieren als App hilft meist.'}
        </p>
        {persisted === false && (
          <SecondaryButton className="mt-4 w-full" onClick={() => void requestPersistence().then(setPersisted)}>
            Dauerhaft speichern anfragen
          </SecondaryButton>
        )}
      </section>

      <p className="mt-8 text-center text-xs text-faint">Engram {__APP_VERSION__}</p>
    </Page>
  );
}
