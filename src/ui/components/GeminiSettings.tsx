import { useEffect, useState } from 'react';
import { listModels, GeminiError, type GeminiModel } from '../../ai/gemini';
import { updateSettings } from '../../db/repo';
import type { Settings } from '../../core/types';
import { inputClass, Notice, QuietButton, SecondaryButton } from './ui';

/** Phase 3: optional own Gemini key – stored only in IndexedDB on this device. */
export function GeminiSettings({ settings }: { settings: Settings }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [models, setModels] = useState<GeminiModel[] | null>(null);
  const hasKey = !!settings.geminiApiKey;

  useEffect(() => {
    if (!settings.geminiApiKey || models) return;
    listModels(settings.geminiApiKey)
      .then(setModels)
      .catch(() => undefined); // offline – keep the stored model
  }, [settings.geminiApiKey, models]);

  const save = async () => {
    const k = key.trim();
    if (!k) return;
    setBusy(true);
    setError(null);
    try {
      const list = await listModels(k);
      await updateSettings({ geminiApiKey: k, geminiModel: list[0]!.id });
      setModels(list);
      setKey('');
    } catch (e) {
      setError(e instanceof GeminiError ? e.message : 'Das hat nicht geklappt.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-3xl bg-surface p-6">
      <h2 className="font-medium">Karten mit Gemini erstellen (optional)</h2>
      <p className="mt-1 text-sm text-muted">
        Mit deinem eigenen Gemini-API-Key erstellt Engram Karten direkt aus Text oder PDF – ohne Umweg über den Chat. Die
        Karten landen trotzdem erst in „Prüfen“. Der Key bleibt nur auf diesem Gerät, kommt nicht ins Backup und geht nur
        an Google.
      </p>
      {hasKey ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm">Eingerichtet ✓</p>
          <label className="block">
            <span className="mb-1 block text-sm text-muted">Modell</span>
            <select
              className={inputClass}
              value={settings.geminiModel ?? ''}
              onChange={(e) => void updateSettings({ geminiModel: e.target.value })}
            >
              {(models ?? (settings.geminiModel ? [{ id: settings.geminiModel, label: settings.geminiModel }] : [])).map(
                (m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ),
              )}
            </select>
          </label>
          <QuietButton
            className="-ml-6"
            onClick={() => void updateSettings({ geminiApiKey: undefined, geminiModel: undefined }).then(() => setModels(null))}
          >
            Key entfernen
          </QuietButton>
        </div>
      ) : (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input
            type="password"
            autoComplete="off"
            className={inputClass}
            placeholder="API-Key einfügen"
            aria-label="Gemini-API-Key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <SecondaryButton type="submit" className="w-full" disabled={!key.trim() || busy}>
            {busy ? 'Prüfe Key …' : 'Key prüfen und speichern'}
          </SecondaryButton>
          <p className="text-xs text-faint">Einen kostenlosen Key gibt es in Google AI Studio unter „Get API key“.</p>
        </form>
      )}
      {error && (
        <div className="mt-3" role="status">
          <Notice>{error}</Notice>
        </div>
      )}
    </section>
  );
}
