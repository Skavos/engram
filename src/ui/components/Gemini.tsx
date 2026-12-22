import { useRef, useState, type ReactNode } from 'react';
import { fileToBase64, GEMINI_CUT, GeminiError, generateCards, MAX_FILE_BYTES, type Material } from '../../ai/gemini';
import type { ParseResult } from '../../db/importSchema';
import type { Settings } from '../../core/types';
import { goesOn } from './ChatExchange';
import { inputClass, noticeAction, QuietButton, Segmented } from './ui';

export type Way = 'gemini' | 'chat';

/** Gemini is offered as soon as there is a key, unless an exchange with the chat is under way (`place` as in useChat). */
export function useWay(settings: Settings | undefined, place: string) {
  const [picked, setWay] = useState<Way | null>(() => (goesOn(place) ? 'chat' : null));
  const hasKey = !!settings?.geminiApiKey && !!settings.geminiModel;
  return { hasKey, way: (picked ?? (hasKey ? 'gemini' : 'chat')) as Way, setWay };
}

export function WaySwitch({ way, onChange, busy }: { way: Way; onChange: (w: Way) => void; busy?: boolean }) {
  return (
    <Segmented
      className="mt-5"
      label="Weg wählen"
      value={way}
      onChange={onChange}
      options={[
        { value: 'gemini', label: 'Mit Gemini', disabled: busy },
        { value: 'chat', label: 'Über Chat', disabled: busy },
      ]}
    />
  );
}

/** Asks the own Gemini key and hands on the parsed answer. */
export function useGemini<T>({
  settings,
  prompt,
  parse,
  onItems,
  onProblem,
}: {
  settings: Settings | undefined;
  prompt: string;
  parse: (raw: string) => ParseResult<T>;
  onItems: (items: T[]) => Promise<void>;
  onProblem: (errors: string[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const ask = async ({ text, files }: MaterialValue = NO_MATERIAL) => {
    setBusy(true);
    onProblem([]);
    const ac = new AbortController();
    abort.current = ac;
    try {
      if (files.reduce((n, f) => n + f.size, 0) > MAX_FILE_BYTES) throw new GeminiError('Die Dateien sind zusammen größer als 15 MB. Bitte aufteilen.');
      const m: Material = { text, files: [] };
      for (const f of files) {
        if (f.type === 'application/pdf') m.files!.push({ mimeType: f.type, base64: await fileToBase64(f), name: f.name });
        else m.text = `${m.text}\n\n${f.name}:\n${await f.text()}`.trim();
      }
      const answer = await generateCards({ key: settings!.geminiApiKey!, model: settings!.geminiModel!, prompt, material: m, signal: ac.signal });
      const r = parse(answer);
      if (!r.ok) onProblem(['Gemini hat geantwortet, aber nicht alles passt:', ...r.errors]);
      else if (r.cut) onProblem([GEMINI_CUT]);
      else await onItems(r.cards);
    } catch (e) {
      onProblem([e instanceof GeminiError ? e.message : 'Das hat nicht geklappt. Bitte nochmal versuchen.']);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };
  const waiting = (text: string): ReactNode => (
    <div className="text-center">
      <p className="text-sm text-muted">{text}</p>
      <QuietButton className="mt-1 w-full" onClick={() => abort.current?.abort()}>
        Abbrechen
      </QuietButton>
    </div>
  );
  return { busy, ask, waiting };
}

export interface MaterialValue {
  text: string;
  files: File[];
}
export const NO_MATERIAL: MaterialValue = { text: '', files: [] };
export const hasMaterial = (m: MaterialValue) => !!m.text.trim() || m.files.length > 0;

/** Script, slides and notes for Gemini; in a chat they are attached there. */
export function MaterialInput({ value, onChange, model, disabled }: { value: MaterialValue; onChange: (v: MaterialValue) => void; model?: string; disabled?: boolean }) {
  const { text, files } = value;
  return (
    <section className="mt-5">
      <textarea
        rows={5}
        className={inputClass}
        placeholder="Text oder Hinweise, zum Beispiel was neu oder wichtig ist"
        value={text}
        onChange={(e) => onChange({ text: e.target.value, files })}
        aria-label="Text oder Hinweise"
        disabled={disabled}
      />
      <label className="mt-3 inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-line bg-surface px-4 text-sm">
        {files.length > 0 ? 'Noch eine Datei' : 'PDF oder Textdatei'}
        <input
          type="file"
          multiple
          accept="application/pdf,.pdf,text/plain,.txt,.md,text/markdown"
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            const more = [...(e.target.files ?? [])];
            e.target.value = '';
            onChange({ text, files: [...files, ...more.filter((f) => !files.some((g) => g.name === f.name && g.size === f.size))] });
          }}
        />
      </label>
      {files.map((f) => (
        <div key={f.name + f.size} className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-sm text-muted">{f.name}</span>
          <button type="button" className={noticeAction} aria-label={`${f.name} entfernen`} disabled={disabled} onClick={() => onChange({ text, files: files.filter((g) => g !== f) })}>
            Entfernen
          </button>
        </div>
      ))}
      <p className="mt-3 text-sm text-muted">Geht an Google ({model}).</p>
    </section>
  );
}
