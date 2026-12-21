import { useState } from 'react';
import { configureScheduler, parseWeights } from '../../core/scheduler';
import type { Settings } from '../../core/types';
import { updateSettings } from '../../db/repo';
import { inputClass, QuietButton, SecondaryButton } from './ui';

/**
 * Own FSRS parameters, e.g. optimised in Anki on the same learner's reviews.
 * Second level only (§6.8) – it sits under „Erweitert“.
 */
export function MemoryParams({ settings }: { settings: Settings }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const custom = !!settings.fsrsWeights;

  const save = async () => {
    const r = parseWeights(text);
    if (!r.ok) return setError(r.error);
    setError(null);
    await updateSettings({ fsrsWeights: r.w });
    configureScheduler(r.w);
    setText('');
  };

  const reset = async () => {
    await updateSettings({ fsrsWeights: undefined });
    configureScheduler(undefined);
  };

  return (
    <div className="mt-3">
      <h3 className="text-sm font-medium text-muted">Gedächtnis-Parameter</h3>
      <p className="mt-1 text-sm">{custom ? 'Eigene Werte aus Anki ✓' : 'Standardwerte'}</p>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <textarea
          rows={3}
          className={`${inputClass} font-mono text-sm`}
          placeholder="0.1018, 0.6116, 2.1270, …"
          aria-label="FSRS-Parameter aus Anki"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
        />
        <p className="text-xs text-faint">In Anki: Stapeloptionen → FSRS → FSRS-Parameter kopieren.</p>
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
