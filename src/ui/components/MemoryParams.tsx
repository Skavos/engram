import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { configureScheduler, parseWeights } from '../../core/scheduler';
import { OPTIMIZE_MIN_REVIEWS } from '../../core/optimize';
import type { Settings } from '../../core/types';
import { db } from '../../db/db';
import { updateSettings } from '../../db/repo';
import { inputClass, QuietButton, SecondaryButton } from './ui';

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

/**
 * Own FSRS parameters: pasted from Anki or re-fitted automatically on the own reviews.
 * Second level only (§6.8) – it sits under „Erweitert“.
 */
export function MemoryParams({ settings }: { settings: Settings }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reviews = useLiveQuery(() => db.reviewLogs.count()) ?? 0;
  const custom = !!settings.fsrsWeights;

  const save = async () => {
    const r = parseWeights(text);
    if (!r.ok) return setError(r.error);
    setError(null);
    await updateSettings({ fsrsWeights: r.w, fsrsSource: 'anki' });
    configureScheduler(r.w);
    setText('');
  };

  const reset = async () => {
    await updateSettings({ fsrsWeights: undefined, fsrsSource: undefined });
    configureScheduler(undefined);
  };

  const status = !custom
    ? 'Standardwerte'
    : settings.fsrsSource === 'auto'
      ? 'An deine Wiederholungen angepasst ✓'
      : 'Eigene Werte aus Anki ✓';

  const auto =
    reviews < OPTIMIZE_MIN_REVIEWS
      ? `Passt sich ab ${OPTIMIZE_MIN_REVIEWS.toLocaleString('de-DE')} Bewertungen automatisch an – bisher ${reviews.toLocaleString('de-DE')}.`
      : settings.fsrsOptimizedAt
        ? `Zuletzt geprüft am ${dateFmt.format(settings.fsrsOptimizedAt)}: ${
            settings.fsrsOptimizeAdopted ? 'neue Werte übernommen.' : 'die bisherigen passen besser.'
          }`
        : 'Wird beim nächsten Start automatisch angepasst.';

  return (
    <div className="mt-3">
      <h3 className="text-sm font-medium text-muted">Gedächtnis-Parameter</h3>
      <p className="mt-1 text-sm">{status}</p>
      <p className="mt-1 text-xs text-faint">{auto}</p>
      <form
        className="mt-4 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <textarea
          rows={3}
          className={`${inputClass} font-mono text-sm`}
          placeholder="Werte aus Anki: 0.1018, 0.6116, …"
          aria-label="FSRS-Parameter aus Anki"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
        />
        {error && (
          <p className="text-sm text-ink" role="status">
            {error}
          </p>
        )}
        <SecondaryButton type="submit" className="w-full" disabled={!text.trim()}>
          Übernehmen
        </SecondaryButton>
        {custom && (
          <QuietButton className="w-full" onClick={() => void reset()}>
            Auf Standard zurücksetzen
          </QuietButton>
        )}
      </form>
    </div>
  );
}
