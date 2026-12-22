import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { importPrompt, parseImport, type ImportCard } from '../../db/importSchema';
import { fileToBase64, GEMINI_CUT, GeminiError, generateCards, MAX_FILE_BYTES, type Material } from '../../ai/gemini';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { AddButton, Chip, Header, inputClass, Link, Menu, Notice, noticeAction, Page, PrimaryButton, QuietButton, Segmented, Slab } from '../components/ui';
import { NewDeckForm } from './Decks';

type Mode = 'gemini' | 'chat';

const NO_DECK = 'Wähl zuerst das Fach.';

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
  const waiting = useLiveQuery(() => db.drafts.count()) ?? 0;
  const [picked, setPickedState] = useState<string | undefined>(() => deckId ?? lastDeck());
  const setPicked = (id: string) => {
    setPickedState(id);
    rememberDeck(id);
  };
  const [choosing, setChoosing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode | null>(null);
  const [material, setMaterial] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const target = decks?.some((d) => d.id === picked) ? picked : decks?.length === 1 ? decks[0]!.id : undefined;
  const toDrafts = async (cards: ImportCard[]) => {
    const { added } = await addDrafts(target!, cards);
    if (added === 0) return setErrors([cards.length === 1 ? 'Diese Karte hast du schon.' : 'Diese Karten hast du alle schon.']);
    setMaterial('');
    setFile(null);
    navigate({ name: 'review' });
  };

  const back: Route = deckId ? { name: 'deck', id: deckId } : { name: 'home' };
  const deck = decks?.find((d) => d.id === target);
  const prompt = importPrompt(deck?.kind);
  const chat = useChat({
    place: 'import',
    prompt,
    hint: 'Füg den Prompt in Claude oder Gemini ein und häng dein Skript an. Die Antwort fügst du dann hier ein.',
    attach: 'Kopiert. Jetzt im Chat einfügen, Skript anhängen, dann die Antwort kopieren und hier einfügen.',
    onCards: toDrafts,
    onProblem: setErrors,
    onLeave: () => navigate(back),
    check: () => (target ? null : NO_DECK),
  });

  if (!decks || !settings || cardCount === undefined) return <Page route={route}>{null}</Page>;

  const hasKey = !!settings.geminiApiKey && !!settings.geminiModel;
  const activeMode: Mode = mode ?? (hasKey ? 'gemini' : 'chat');
  const choose = choosing || !target;

  const submitGemini = async () => {
    if (!target) return setErrors([NO_DECK]);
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
      const r = parseImport(text);
      if (!r.ok) setErrors(['Gemini hat geantwortet, aber nicht alles passt:', ...r.errors]);
      else if (r.cut) setErrors([GEMINI_CUT]);
      else await toDrafts(r.cards);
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
          <p className="text-sm text-muted">Gemini liest, meist unter einer Minute.</p>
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
      chat.footer
    );

  return (
    <Page route={route} tone={deck && toneOf(deck)} footer={adding || !target ? undefined : footer}>
      <Slab className="pb-5">
        {/* Moving over from Anki happens once or twice, a script nearly every week: visible while the
            app is still empty, after that in the menu. */}
        <Header
          title="Karten importieren"
          back={back}
          menu={cardCount > 0 && <Menu items={[{ label: 'Aus Anki übernehmen', onSelect: () => navigate({ name: 'anki' }) }]} />}
        />
        <button
          type="button"
          aria-expanded={choose}
          disabled={!target}
          onClick={() => setChoosing((o) => !o)}
          className="mt-4 flex w-full items-end justify-between gap-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-sm text-muted">Fach</span>
            <span className="headline block">{deck?.name ?? (decks.length ? 'Welches?' : 'Noch keins')}</span>
          </span>
          {target && <span className="shrink-0 pb-1 text-sm text-muted underline underline-offset-4">{choosing ? 'Fertig' : 'Ändern'}</span>}
        </button>
      </Slab>

      {waiting > 0 && (
        <div className="mt-5">
          <Notice
            action={
              <Link to={{ name: 'review' }} className={noticeAction}>
                Prüfen
              </Link>
            }
          >
            {waiting === 1 ? '1 Karte wartet' : `${waiting} Karten warten`} schon aufs Prüfen.
          </Notice>
        </div>
      )}
      {choose && (
        <section className="fade-in mt-5">
          {!adding && (
            <div className="flex flex-wrap gap-2">
              {decks.map((d) => (
                <Chip
                  key={d.id}
                  tone={toneOf(d)}
                  active={target === d.id}
                  onClick={() => {
                    setPicked(d.id);
                    setChoosing(false);
                    setErrors([]);
                  }}
                >
                  {d.name}
                </Chip>
              ))}
              <AddButton onClick={() => setAdding(true)}>Neues Fach</AddButton>
            </div>
          )}
          {adding && (
            <NewDeckForm
              onDone={() => setAdding(false)}
              onCreated={(id) => {
                setPicked(id);
                setChoosing(false);
                setErrors([]);
              }}
            />
          )}
        </section>
      )}
      {hasKey && !choose && (
        <Segmented
          className="mt-5"
          label="Weg wählen"
          value={activeMode}
          onChange={(m) => setMode(m)}
          options={[
            { value: 'gemini', label: 'Mit Gemini' },
            { value: 'chat', label: 'Über Chat' },
          ]}
        />
      )}

      {choose ? null : activeMode === 'gemini' ? (
        <section className="mt-5">
          <textarea
            rows={5}
            className={inputClass}
            placeholder="Text aus deinem Skript"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            aria-label="Material"
            disabled={busy}
          />
          <div className="mt-3 flex items-center gap-3">
            <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-line bg-surface px-4 text-sm">
              {file ? 'Andere Datei' : 'PDF oder Textdatei'}
              <input
                type="file"
                accept="application/pdf,.pdf,text/plain,.txt,.md,text/markdown"
                className="hidden"
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {file && (
              <>
                <span className="min-w-0 flex-1 truncate text-sm text-muted">{file.name}</span>
                <button type="button" className={noticeAction} onClick={() => setFile(null)}>
                  Entfernen
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-sm text-muted">Geht an Google ({settings.geminiModel}).</p>
        </section>
      ) : (
        chat.body
      )}

      <Problems errors={errors} />
      {cardCount === 0 && !adding && (
        <p className="mt-6 text-sm text-muted">
          Schon Karten in Anki?{' '}
          <Link to={{ name: 'anki' }} className="inline-flex min-h-12 items-center text-ink underline underline-offset-4">
            Übernehmen
          </Link>
        </p>
      )}
    </Page>
  );
}
