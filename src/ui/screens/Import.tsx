import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { importPrompt, parseImport } from '../../db/importSchema';
import { fileToBase64, GeminiError, generateCards, MAX_FILE_BYTES, type Material } from '../../ai/gemini';
import { navigate, type Route } from '../router';
import { Chip, Header, inputClass, Link, Notice, Page, PrimaryButton, QuietButton, SecondaryButton } from '../components/ui';
import { NewDeckForm } from './Decks';

type Mode = 'gemini' | 'chat';

export function Import({ route, deckId }: { route: Route; deckId?: string }) {
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const settings = useLiveQuery(() => getSettings());
  const [picked, setPicked] = useState<string | undefined>(deckId);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [raw, setRaw] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode | null>(null);
  const [material, setMaterial] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.length) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [errors]);

  if (!decks || !settings) return <Page route={route}>{null}</Page>;

  const hasKey = !!settings.geminiApiKey && !!settings.geminiModel;
  const activeMode: Mode = mode ?? (hasKey ? 'gemini' : 'chat');
  const target = picked ?? (decks.length === 1 ? decks[0]!.id : undefined);
  const deck = decks.find((d) => d.id === target);
  const prompt = importPrompt(deck?.kind);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const toDrafts = async (text: string, fromGemini: boolean) => {
    const r = parseImport(text);
    if (!r.ok) {
      setErrors(fromGemini ? ['Gemini hat geantwortet, aber nicht alles passt:', ...r.errors] : r.errors);
      return;
    }
    setErrors([]);
    await addDrafts(target!, r.cards);
    setRaw('');
    setMaterial('');
    setFile(null);
    navigate({ name: 'review' });
  };

  const submitChat = async () => {
    if (!target) return setErrors(['Wähle zuerst das Fach, in das die Karten sollen.']);
    await toDrafts(raw, false);
  };

  const submitGemini = async () => {
    if (!target) return setErrors(['Wähle zuerst das Fach, in das die Karten sollen.']);
    if (!material.trim() && !file) return setErrors(['Füge Text ein oder wähle eine Datei.']);
    setBusy(true);
    setErrors([]);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const m: Material = { text: material };
      if (file) {
        if (file.size > MAX_FILE_BYTES) throw new GeminiError('Die Datei ist größer als 15 MB. Bitte aufteilen.');
        if (file.type === 'application/pdf') {
          m.file = { mimeType: 'application/pdf', base64: await fileToBase64(file), name: file.name };
        } else {
          m.text = `${material}\n\n${await file.text()}`.trim();
        }
      }
      const text = await generateCards({
        key: settings.geminiApiKey!,
        model: settings.geminiModel!,
        prompt,
        material: m,
        signal: ac.signal,
      });
      await toDrafts(text, true);
    } catch (e) {
      setErrors([e instanceof GeminiError ? e.message : 'Das hat nicht geklappt. Bitte nochmal versuchen.']);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const footer =
    activeMode === 'gemini' ? (
      busy ? (
        <div className="text-center">
          <p className="text-sm text-muted">Gemini liest dein Material … das dauert meist unter einer Minute.</p>
          <QuietButton className="mt-1 w-full" onClick={() => abortRef.current?.abort()}>
            Abbrechen
          </QuietButton>
        </div>
      ) : (
        <PrimaryButton className="w-full" disabled={!material.trim() && !file} onClick={() => void submitGemini()}>
          Karten erstellen
        </PrimaryButton>
      )
    ) : (
      <PrimaryButton className="w-full" disabled={!raw.trim()} onClick={() => void submitChat()}>
        Weiter zum Prüfen
      </PrimaryButton>
    );

  return (
    <Page route={route} footer={footer}>
      <Header title="Karten importieren" />

      <section className="mt-2">
        <h2 className="text-sm font-medium text-muted">1 · Fach</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {decks.map((d) => (
            <Chip key={d.id} active={target === d.id} onClick={() => setPicked(d.id)}>
              {d.name}
            </Chip>
          ))}
          {!adding && <Chip onClick={() => setAdding(true)}>+ Neues Fach</Chip>}
        </div>
        {adding && <NewDeckForm onDone={() => setAdding(false)} onCreated={(id) => setPicked(id)} />}
      </section>

      {hasKey && (
        <div className="mt-8 flex gap-2" role="group" aria-label="Weg wählen">
          <Chip active={activeMode === 'gemini'} onClick={() => setMode('gemini')}>
            Direkt mit Gemini
          </Chip>
          <Chip active={activeMode === 'chat'} onClick={() => setMode('chat')}>
            Über den Chat
          </Chip>
        </div>
      )}

      {activeMode === 'gemini' ? (
        <section className="mt-6">
          <h2 className="text-sm font-medium text-muted">2 · Material</h2>
          <textarea
            rows={8}
            className={`${inputClass} mt-2`}
            placeholder="Text einfügen – z. B. von einer Webseite oder aus deinem Skript"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            aria-label="Material"
            disabled={busy}
          />
          <div className="mt-3 flex items-center gap-3">
            <label className="inline-flex min-h-12 cursor-pointer items-center rounded-2xl border border-line bg-surface px-4 text-sm">
              {file ? 'Andere Datei' : 'PDF oder Textdatei wählen'}
              <input
                type="file"
                accept="application/pdf,.pdf,text/plain,.txt,.md,text/markdown"
                className="hidden"
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {file && (
              <span className="min-w-0 flex-1 truncate text-sm text-muted">
                {file.name}{' '}
                <button type="button" className="text-faint underline" onClick={() => setFile(null)}>
                  entfernen
                </button>
              </span>
            )}
          </div>
          <p className="mt-3 text-xs text-faint">
            Text und Datei gehen direkt an Google ({settings.geminiModel}). Die Karten landen danach in „Prüfen“.
          </p>
        </section>
      ) : (
        <>
          <section className="mt-8">
            <h2 className="text-sm font-medium text-muted">2 · Prompt kopieren</h2>
            <p className="mt-1 text-sm text-faint">
              In Claude oder Gemini einfügen, dein Skript, deine Folien oder den Text der Webseite anhängen und abschicken.
            </p>
            <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-2xl bg-sunk p-4 text-xs leading-relaxed text-muted">
              {prompt}
            </pre>
            <SecondaryButton className="mt-3 w-full" onClick={() => void copy()}>
              {copied ? 'Kopiert ✓' : 'Prompt kopieren'}
            </SecondaryButton>
          </section>

          <section className="mt-8">
            <h2 className="text-sm font-medium text-muted">3 · Ergebnis einfügen</h2>
            <textarea
              rows={8}
              className={`${inputClass} mt-2 font-mono text-sm`}
              placeholder='[{"front": "…", "back": "…", "source": {"doc": "…", "page": 1}, "topic": "…"}]'
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              spellCheck={false}
              aria-label="JSON aus dem Chat"
            />
            {!hasKey && (
              <p className="mt-3 text-xs text-faint">
                Tipp: Mit einem eigenen Gemini-Key geht es auch ohne Kopieren –{' '}
                <Link to={{ name: 'settings' }} className="underline">
                  Einstellungen
                </Link>
                .
              </p>
            )}
          </section>
        </>
      )}

      {errors.length > 0 && (
        <div ref={errorRef} className="mt-4" role="status">
          <Notice>
            <p className="font-medium text-ink">Fast geschafft – ein paar Dinge passen noch nicht:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {errors.slice(0, 8).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {errors.length > 8 && <p className="mt-1">… und {errors.length - 8} weitere.</p>}
          </Notice>
        </div>
      )}
      <p className="mt-4 text-xs text-faint">
        Neue Karten landen zuerst in „Prüfen“ – aktiv werden sie erst, wenn du sie durchgesehen hast.
      </p>
    </Page>
  );
}
