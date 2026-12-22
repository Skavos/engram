import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { parseImport } from '../../db/importSchema';
import { GeminiError, generateCards } from '../../ai/gemini';
import { canImprove, cursorOf, improvePrompt, nextPortion, PORTION, type Cursor } from '../../core/improve';
import { isLeech, lapsesSinceBaseline } from '../../core/leech';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { CopyPrompt, Problems, usePasteAnswer } from '../components/ChatExchange';
import { Chip, Header, Notice, Page, PrimaryButton, QuietButton, SecondaryButton, Segmented } from '../components/ui';

type Which = 'slipping' | 'all';

/** How far the walk through all cards got. Android may drop the app while you are in the chat. */
interface Progress {
  which?: Which;
  /** Everything up to here has been looked at. */
  done?: Cursor;
  /** The end of the portion that is with the chat right now. */
  sent?: Cursor;
}
const keyOf = (deckId: string) => `engram.improve.${deckId}`;
function readProgress(deckId: string): Progress {
  try {
    return (JSON.parse(localStorage.getItem(keyOf(deckId)) ?? 'null') as Progress | null) ?? {};
  } catch {
    return {};
  }
}

export function Improve({ route, deckId }: { route: Route; deckId: string }) {
  const deck = useLiveQuery(async () => (await db.decks.get(deckId)) ?? null, [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const settings = useLiveQuery(() => getSettings());
  const [progress, setProgressState] = useState(() => readProgress(deckId));
  const [errors, setErrors] = useState<string[]>([]);
  const [nothing, setNothing] = useState(false);
  const [mode, setMode] = useState<'gemini' | 'chat' | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  const setProgress = (p: Progress) => {
    setProgressState(p);
    try {
      localStorage.setItem(keyOf(deckId), JSON.stringify(p));
    } catch {
      /* private mode */
    }
  };

  const usable = (cards ?? []).filter(canImprove);
  const slipping = usable.filter(isLeech).sort((a, b) => lapsesSinceBaseline(b) - lapsesSinceBaseline(a));
  const which: Which = slipping.length === 0 ? 'all' : (progress.which ?? 'slipping');
  const portion = nextPortion(usable, progress.done);
  const picked = which === 'slipping' ? slipping.slice(0, PORTION) : portion.cards;
  const end = which === 'all' && picked.length ? cursorOf(picked.at(-1)!) : undefined;

  /** `sent` = end of the portion this answer is about. */
  const take = async (text: string, sent: Cursor | undefined): Promise<boolean> => {
    setNothing(false);
    const r = parseImport(text, { allowEmpty: true });
    if (!r.ok) {
      setErrors(r.errors);
      return false;
    }
    setErrors([]);
    const n = await addDrafts(deckId, r.cards);
    setProgress({ which, done: sent ?? progress.done });
    if (n > 0) navigate({ name: 'review' });
    else setNothing(true);
    return true;
  };
  const answer = usePasteAnswer({ onAnswer: (t) => take(t, which === 'all' ? progress.sent : undefined), onProblem: setErrors });

  if (!cards || !settings || deck === undefined) return <Page route={route}>{null}</Page>;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Karten verbessern" back={{ name: 'decks' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }

  const hasKey = !!settings.geminiApiKey && !!settings.geminiModel;
  const way = mode ?? (hasKey ? 'gemini' : 'chat');
  const prompt = improvePrompt(deck.name, picked);
  const finished = which === 'all' && usable.length > 0 && picked.length === 0;

  const askGemini = async () => {
    setBusy(true);
    setErrors([]);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const text = await generateCards({ key: settings.geminiApiKey!, model: settings.geminiModel!, prompt, material: {}, signal: ac.signal });
      await take(text, end);
    } catch (e) {
      setErrors([e instanceof GeminiError ? e.message : 'Das hat nicht geklappt. Bitte nochmal versuchen.']);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const footer = !picked.length ? undefined : way === 'chat' ? (
    answer.button
  ) : busy ? (
    <div className="text-center">
      <p className="text-sm text-muted">Gemini liest deine Karten … das dauert meist unter einer Minute.</p>
      <QuietButton className="mt-1 w-full" onClick={() => abort.current?.abort()}>
        Abbrechen
      </QuietButton>
    </div>
  ) : (
    <PrimaryButton className="w-full" onClick={() => void askGemini()}>
      Vorschläge holen
    </PrimaryButton>
  );

  return (
    <Page route={route} tone={toneOf(deck)} footer={footer}>
      <Header title="Karten verbessern" back={{ name: 'deck', id: deckId }} />
      <p className="mt-2 text-sm text-muted">
        Eine KI macht Vorschläge, du entscheidest bei jeder Karte.
      </p>
      {hasKey && picked.length > 0 && (
        <Segmented
          className="mt-4"
          label="Weg wählen"
          value={way}
          onChange={setMode}
          options={[
            { value: 'gemini', label: 'Mit Gemini', disabled: busy },
            { value: 'chat', label: 'Über Chat', disabled: busy },
          ]}
        />
      )}

      {usable.length === 0 ? (
        <p className="mt-8 text-muted">Hier gibt es noch keine passenden Karten. Karten mit Bild bleiben, wie sie sind.</p>
      ) : (
        <section className="mt-8">
          <h2 className="value">{way === 'chat' && !finished ? '1. Karten' : 'Karten'}</h2>
          {slipping.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip disabled={busy} active={which === 'slipping'} onClick={() => setProgress({ ...progress, which: 'slipping' })}>
                Hakt immer wieder ({slipping.length})
              </Chip>
              <Chip disabled={busy} active={which === 'all'} onClick={() => setProgress({ ...progress, which: 'all' })}>
                Alle ({usable.length})
              </Chip>
            </div>
          )}
          {finished ? (
            <>
              <p className="mt-2 text-muted">Alle {usable.length} Karten sind einmal durchgesehen.</p>
              <SecondaryButton className="mt-4 w-full" onClick={() => setProgress({ which: 'all' })}>
                Von vorn beginnen
              </SecondaryButton>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">
              {which === 'slipping'
                ? picked.length < slipping.length
                  ? `Zuerst die ${PORTION}, die am häufigsten haken`
                  : 'Hier lohnt es sich am meisten.'
                : usable.length <= PORTION
                  ? `${usable.length === 1 ? 'Eine Karte' : `Alle ${usable.length} Karten`} auf einmal`
                  : `Karte ${portion.from + 1} bis ${portion.from + picked.length} von ${usable.length}`}
            </p>
          )}
        </section>
      )}

      {nothing && (
        <div className="mt-4" role="status">
          <Notice>Hier war nichts zu verbessern. Die Karten bleiben, wie sie sind.</Notice>
        </div>
      )}

      {picked.length > 0 && way === 'chat' && (
        <>
          <CopyPrompt
            key={`${which}:${portion.from}`}
            title="2. Prompt kopieren"
            hint="In Claude oder Gemini einfügen und abschicken. Die Karten sind schon dabei."
            prompt={prompt}
            onCopied={() => {
              setNothing(false);
              setProgress({ ...progress, which, sent: end });
            }}
          />
          {answer.step('3. Antwort einfügen', '[{"id": "…", "front": "…", "back": "…", "why": "…"}]')}
        </>
      )}
      {picked.length > 0 && way === 'gemini' && (
        <p className="mt-3 text-sm text-muted">Geht an Google ({settings.geminiModel}). Danach prüfst du die Vorschläge.</p>
      )}
      <Problems errors={errors} />
    </Page>
  );
}
