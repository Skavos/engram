import { useRef, useState } from 'react';
import type { SqlJsStatic } from 'sql.js';
import { AnkiReadError, readAnkiFile } from '../../anki/read';
import { applyImport, planImport, type ImportPlan, type ImportResult } from '../../anki/apply';
import { maybeOptimize } from '../../optimizer/run';
import { forgetMedia } from '../media';
import { navigate, type Route } from '../router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings } from '../../db/repo';
import { ImportSourceSwitch } from '../components/ImportSource';
import { Disclosure, Header, Notice, Page, PrimaryButton, QuietButton, SecondaryButton } from '../components/ui';

/** SQLite (WebAssembly) is loaded only when an Anki file is actually opened. */
async function loadSql(): Promise<SqlJsStatic> {
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')]);
  return initSqlJs({ locateFile: () => wasmUrl });
}

type Phase =
  | { kind: 'pick' }
  | { kind: 'reading' }
  | { kind: 'plan'; plan: ImportPlan }
  | { kind: 'saving'; done: number; total: number }
  | { kind: 'done'; result: ImportResult }
  | { kind: 'error'; message: string };

const n = (count: number, one: string, many: string) => `${count.toLocaleString('de-DE')} ${count === 1 ? one : many}`;

export function AnkiImport({ route }: { route: Route }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const inputRef = useRef<HTMLInputElement>(null);
  const [showHow, setShowHow] = useState(false);
  const known = useLiveQuery(async () => {
    const [settings, card] = await Promise.all([getSettings(), db.cards.filter((c) => !!c.ankiKey).first()]);
    return { hasGemini: !!settings.geminiApiKey && !!settings.geminiModel, again: !!card };
  });
  const again = known?.again ?? false;

  const pick = () => {
    if (inputRef.current) inputRef.current.value = '';
    inputRef.current?.click();
  };

  const read = async (file: File | undefined) => {
    if (!file) return;
    setPhase({ kind: 'reading' });
    try {
      const anki = await readAnkiFile(new Uint8Array(await file.arrayBuffer()), loadSql);
      const plan = await planImport(anki);
      if (plan.added.length + plan.updated.length + plan.caughtUp.length + plan.refilled.length + plan.unchanged === 0) {
        setPhase({ kind: 'error', message: 'In der Datei sind keine Karten.' });
        return;
      }
      setPhase({ kind: 'plan', plan });
    } catch (e) {
      setPhase({
        kind: 'error',
        message: e instanceof AnkiReadError ? e.message : 'Die Datei ließ sich nicht lesen. Exportiere sie in Anki bitte noch einmal.',
      });
    }
  };

  const save = async (plan: ImportPlan) => {
    setPhase({ kind: 'saving', done: 0, total: 1 });
    try {
      const result = await applyImport(plan, (done, total) => setPhase({ kind: 'saving', done, total }));
      forgetMedia();
      // With enough own history, fit the parameters right away (silently; only adopted if better).
      if (result.optimizeNow) void maybeOptimize(new Date(), { force: true });
      setPhase({ kind: 'done', result });
    } catch {
      setPhase({ kind: 'error', message: 'Beim Speichern ist etwas schiefgegangen. Es wurde nichts übernommen.' });
    }
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      className="hidden"
      // No `accept`: Android's picker greys out .apkg files it has no type for.
      onChange={(e) => void read(e.target.files?.[0])}
    />
  );

  let body;
  let footer;
  switch (phase.kind) {
    case 'pick':
    case 'error':
      body = (
        <>
          {phase.kind === 'error' && (
            <div className="mt-4" role="status">
              <Notice>{phase.message}</Notice>
            </div>
          )}
          {again ? (
            <>
              <p className="mt-8 text-muted">Neue Karten kommen dazu. Was du hier gelernt hast, bleibt.</p>
              <Disclosure className="mt-2" open={showHow} onToggle={() => setShowHow((o) => !o)}>
                So exportierst du aus Anki
              </Disclosure>
              {showHow && <HowTo className="fade-in mt-2" />}
            </>
          ) : (
            <>
              <p className="mt-8 text-muted">Lernstand, Verlauf und Bilder kommen mit.</p>
              <HowTo className="mt-6" />
            </>
          )}
        </>
      );
      footer = (
        <PrimaryButton className="w-full" onClick={pick}>
          {phase.kind === 'error' ? 'Andere Datei wählen' : 'Anki-Datei wählen'}
        </PrimaryButton>
      );
      break;

    case 'reading':
      body = null;
      footer = <p className="py-3 text-center text-sm text-muted">Lese die Anki-Datei …</p>;
      break;

    case 'plan': {
      const { plan } = phase;
      const text = plan.file.kind === 'text';
      const noProgress = !text && !plan.file.collection.hasScheduling;
      const count = plan.added.length;
      const changes = count + plan.updated.length + plan.caughtUp.length + plan.refilled.length;
      body = (
        <>
          <p className="mt-4 font-read text-2xl">
            {count ? n(count, 'Karte', 'Karten') : changes ? 'Keine neuen Karten' : 'Nichts Neues'}
          </p>
          {plan.decks.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {plan.decks.map((d) => (
                <li key={d.name} className="py-3">
                  <p className="font-read text-lg">{d.name}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {[
                      n(d.cards, 'Karte', 'Karten'),
                      d.studied ? `${d.studied.toLocaleString('de-DE')} mit Lernstand` : null,
                      d.suspended ? `${d.suspended.toLocaleString('de-DE')} ausgesetzt` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="text-xs text-faint">{d.existing ? 'Kommt zu deinem Fach' : 'Neues Fach'}</p>
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-4 space-y-1 text-sm text-muted">
            {plan.reviews > 0 && <li>Lernverlauf: {n(plan.reviews, 'Wiederholung', 'Wiederholungen')}</li>}
            {plan.images > 0 && <li>{n(plan.images, 'Bild', 'Bilder')}</li>}
            {plan.params?.adopt && <li>Gedächtnis-Parameter aus Anki werden übernommen</li>}
            {plan.updated.length > 0 && (
              <li>{n(plan.updated.length, 'Karte', 'Karten')} schon da – Text wird aktualisiert, Lernstand bleibt</li>
            )}
            {plan.caughtUp.length > 0 && <li>{n(plan.caughtUp.length, 'Karte', 'Karten')} schon da – bekommen ihren Lernstand aus Anki</li>}
            {plan.unchanged > 0 && <li>{n(plan.unchanged, 'Karte', 'Karten')} schon da und unverändert</li>}
          </ul>
          {(text || noProgress || plan.missingMedia.length > 0) && (
            <div className="mt-4 space-y-2">
              {text && <Notice>Nur Text: ohne Lernstand und Bilder. Mit beidem geht es als „Anki-Stapelpaket“.</Notice>}
              {noProgress && <Notice>Ohne Zeitplanung exportiert – alle Karten starten neu.</Notice>}
              {!text && plan.missingMedia.length > 0 && (
                <Notice>{n(plan.missingMedia.length, 'Bild fehlt', 'Bilder fehlen')} in der Datei – „Einschließlich Medien“ angehakt?</Notice>
              )}
            </div>
          )}
        </>
      );
      footer =
        changes > 0 ? (
          <div className="space-y-1">
            <PrimaryButton className="w-full" onClick={() => void save(plan)}>
              Übernehmen
            </PrimaryButton>
            <QuietButton className="w-full" onClick={pick}>
              Andere Datei
            </QuietButton>
          </div>
        ) : (
          <div className="space-y-1">
            <PrimaryButton className="w-full" onClick={() => navigate({ name: 'decks' })}>
              Zu den Fächern
            </PrimaryButton>
            <QuietButton className="w-full" onClick={pick}>
              Andere Datei
            </QuietButton>
          </div>
        );
      break;
    }

    case 'saving':
      body = null;
      footer = (
        <p className="py-3 text-center text-sm text-muted" role="status">
          {phase.total > 1 && phase.done < phase.total ? `Bilder vorbereiten … ${phase.done} / ${phase.total}` : 'Speichere …'}
        </p>
      );
      break;

    case 'done': {
      const r = phase.result;
      body = (
        <>
          <p className="mt-4 font-read text-2xl">Übernommen.</p>
          <ul className="mt-3 space-y-1 text-sm text-muted">
            {r.added > 0 && <li>{n(r.added, 'Karte', 'Karten')} neu{r.decks ? ` · ${n(r.decks, 'neues Fach', 'neue Fächer')}` : ''}</li>}
            {r.updated > 0 && <li>{n(r.updated, 'Text', 'Texte')} aktualisiert</li>}
            {r.caughtUp > 0 && <li>{n(r.caughtUp, 'Karte hat', 'Karten haben')} jetzt den Lernstand aus Anki</li>}
            {r.paramsAdopted && <li>Gedächtnis-Parameter aus Anki gelten jetzt</li>}
            {r.optimizeNow && <li>Die Parameter werden im Hintergrund an deinen Verlauf angepasst</li>}
          </ul>
        </>
      );
      footer = (
        <div className="space-y-2">
          <PrimaryButton className="w-full" onClick={() => navigate({ name: 'home' })}>
            Zur Startseite
          </PrimaryButton>
          <SecondaryButton className="w-full" onClick={() => navigate({ name: 'decks' })}>
            Fächer ansehen
          </SecondaryButton>
        </div>
      );
      break;
    }
  }

  if (!known) return <Page route={route}>{null}</Page>;
  const choosing = phase.kind === 'pick' || phase.kind === 'error';
  return (
    <Page route={route} footer={footer}>
      <Header title={choosing ? 'Karten importieren' : 'Aus Anki übernehmen'} />
      {choosing && <ImportSourceSwitch value="anki" hasGemini={known.hasGemini} />}
      {body}
      {fileInput}
    </Page>
  );
}

const STEPS: Array<{ title: string; text: string }> = [
  { title: 'In Anki: Datei → Exportieren', text: 'Am Computer, als „Anki-Stapelpaket (.apkg)“, „Alle Stapel“. Häkchen bei Zeitplanung, Medien und Stapelprofile.' },
  { title: 'Datei aufs Handy bringen', text: 'Zum Beispiel über Google Drive.' },
  { title: 'Unten die Datei wählen', text: 'Du siehst zuerst, was drin ist.' },
];

function HowTo({ className }: { className: string }) {
  return (
    <ol className={`space-y-5 ${className}`}>
      {STEPS.map((s, i) => (
        <li key={s.title} className="flex gap-4">
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sunk text-sm text-muted">
            {i + 1}
          </span>
          <div className="min-w-0 pt-0.5">
            <p>{s.title}</p>
            <p className="mt-0.5 text-sm text-faint">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
