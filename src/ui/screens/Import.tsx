import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { importPrompt, parseImport } from '../../db/importSchema';
import { fileToBase64, GeminiError, generateCards, MAX_FILE_BYTES, type Material } from '../../ai/gemini';
import { navigate, type Route } from '../router';
import { AddButton, Chip, Disclosure, Header, inputClass, Link, Menu, Notice, Page, PrimaryButton, QuietButton, SecondaryButton, Segmented } from '../components/ui';
import { NewDeckForm } from './Decks';

type Mode = 'gemini' | 'chat';

const DECK_KEY = 'engram.importDeck';
/** Android may reload the app while you are in the chat – remember the chosen deck. */
function lastDeck(): string | undefined {
  try {
    return localStorage.getItem(DECK_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
function rememberDeck(id: string) {
  try {
    localStorage.setItem(DECK_KEY, id);
  } catch {
    /* private mode */
  }
}

export function Import({ route, deckId }: { route: Route; deckId?: string }) {
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const settings = useLiveQuery(() => getSettings());
  const cardCount = useLiveQuery(() => db.cards.count());
  const [picked, setPickedState] = useState<string | undefined>(() => deckId ?? lastDeck());
  const setPicked = (id: string) => {
    setPickedState(id);
    rememberDeck(id);
  };
  const [manual, setManual] = useState(false);
  const rawRef = useRef<HTMLTextAreaElement>(null);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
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

  if (!decks || !settings || cardCount === undefined) return <Page route={route}>{null}</Page>;

  const hasKey = !!settings.geminiApiKey && !!settings.geminiModel;
  const activeMode: Mode = mode ?? (hasKey ? 'gemini' : 'chat');
  const target = decks.some((d) => d.id === picked) ? picked : decks.length === 1 ? decks[0]!.id : undefined;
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

  /** The chat answer is usually already on the clipboard – one tap instead of long-press → paste. */
  const pasteAnswer = async () => {
    if (!target) return setErrors(['Wähle zuerst das Fach, in das die Karten sollen.']);
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setManual(true);
      window.setTimeout(() => rawRef.current?.focus(), 50);
      return;
    }
    if (!text.trim()) return setErrors(['Die Zwischenablage ist leer. Kopiere zuerst die Antwort im Chat.']);
    setRaw(text);
    const r = parseImport(text);
    if (!r.ok) setManual(true);
    await toDrafts(text, false);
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
      manual && raw.trim() ? (
        <PrimaryButton className="w-full" onClick={() => void submitChat()}>
          Weiter zum Prüfen
        </PrimaryButton>
      ) : (
        <PrimaryButton className="w-full" onClick={() => void pasteAnswer()}>
          Antwort einfügen
        </PrimaryButton>
      )
    );

  return (
    <Page route={route} footer={footer}>
      {/* Moving over from Anki happens once or twice, a script nearly every week: visible while the
          app is still empty, after that in the menu. */}
      <Header
        title="Karten importieren"
        menu={cardCount > 0 && <Menu items={[{ label: 'Aus Anki übernehmen', onSelect: () => navigate({ name: 'anki' }) }]} />}
      />
      {cardCount === 0 && (
        <p className="mt-2 text-sm text-muted">
          Schon Karten in Anki?{' '}
          <Link to={{ name: 'anki' }} className="inline-flex min-h-12 items-center text-ink underline underline-offset-4">
            Übernehmen
          </Link>
        </p>
      )}
      {hasKey && (
        <Segmented
          className="mt-2"
          label="Weg wählen"
          value={activeMode}
          onChange={(m) => setMode(m)}
          options={[
            { value: 'gemini', label: 'Mit Gemini' },
            { value: 'chat', label: 'Über Chat' },
          ]}
        />
      )}

      <section className="mt-8">
        <h2 className="text-sm font-semibold text-muted">1. Fach</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {decks.map((d) => (
            <Chip key={d.id} active={target === d.id} onClick={() => setPicked(d.id)}>
              {d.name}
            </Chip>
          ))}
          {!adding && <AddButton onClick={() => setAdding(true)}>Neues Fach</AddButton>}
        </div>
        {adding && <NewDeckForm onDone={() => setAdding(false)} onCreated={(id) => setPicked(id)} />}
      </section>

      {activeMode === 'gemini' ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted">2. Material</h2>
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
                <button type="button" className="text-muted underline" onClick={() => setFile(null)}>
                  entfernen
                </button>
              </span>
            )}
          </div>
          <p className="mt-3 text-sm text-muted">Geht an Google ({settings.geminiModel}). Danach prüfst du die Karten.</p>
        </section>
      ) : (
        <>
          <section className="mt-8">
            <h2 className="text-sm font-semibold text-muted">2. Prompt kopieren</h2>
            <p className="mt-1 text-sm text-muted">In Claude oder Gemini einfügen, Material anhängen, abschicken.</p>
            <SecondaryButton className="mt-3 w-full" onClick={() => void copy()}>
              {copied ? 'Kopiert' : 'Prompt kopieren'}
            </SecondaryButton>
            <Disclosure className="mt-1" open={showPrompt} onToggle={() => setShowPrompt((o) => !o)}>
              Prompt ansehen
            </Disclosure>
            {showPrompt && (
              <pre className="fade-in mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-2xl bg-sunk p-4 text-sm leading-relaxed text-muted">
                {prompt}
              </pre>
            )}
          </section>

          <section className="mt-8">
            <h2 className="text-sm font-semibold text-muted">3. Antwort einfügen</h2>
            <p className="mt-1 text-sm text-muted">Die Antwort im Chat kopieren, dann unten tippen.</p>
            <Disclosure className="mt-1" open={manual} onToggle={() => setManual((m) => !m)}>
              Von Hand einfügen
            </Disclosure>
            {manual && (
              <textarea
                ref={rawRef}
                rows={8}
                className={`${inputClass} fade-in mt-1 font-mono text-sm`}
                placeholder='[{"front": "…", "back": "…", "source": {"doc": "…", "page": 1}, "topic": "…"}]'
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                spellCheck={false}
                aria-label="JSON aus dem Chat"
              />
            )}
          </section>
        </>
      )}

      {errors.length > 0 && (
        <div ref={errorRef} className="mt-4" role="status">
          <Notice>
            {errors.length === 1 ? (
              <p>{errors[0]}</p>
            ) : (
              <>
                <p className="font-semibold text-ink">Fast geschafft – ein paar Dinge passen noch nicht:</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">
                  {errors.slice(0, 8).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            )}
            {errors.length > 8 && <p className="mt-1">… und {errors.length - 8} weitere.</p>}
          </Notice>
        </div>
      )}
    </Page>
  );
}
