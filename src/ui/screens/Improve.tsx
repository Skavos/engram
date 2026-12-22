import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { GEMINI_CUT, GeminiError, generateCards } from '../../ai/gemini';
import { canImprove, hardestFirst, improvePrompt, MAX_CARDS } from '../../core/improve';
import { isLeech } from '../../core/leech';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { CopyPrompt, Problems, usePasteAnswer } from '../components/ChatExchange';
import { Chip, Header, Notice, Page, PrimaryButton, QuietButton, Segmented } from '../components/ui';

export function Improve({ route, deckId }: { route: Route; deckId: string }) {
  const deck = useLiveQuery(async () => (await db.decks.get(deckId)) ?? null, [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const settings = useLiveQuery(() => getSettings());
  const [onlySlipping, setOnlySlipping] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [nothing, setNothing] = useState(false);
  const [mode, setMode] = useState<'gemini' | 'chat' | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  const take = async (answer: ImportCard[]) => {
    const n = await addDrafts(deckId, answer);
    if (n > 0) navigate({ name: 'review' });
    else setNothing(true);
  };
  const answer = usePasteAnswer({
    place: `improve/${deckId}`,
    allowEmpty: true,
    onCards: take,
    onProblem: (e) => {
      setNothing(false);
      setErrors(e);
    },
  });

  if (!cards || !settings || deck === undefined) return <Page route={route}>{null}</Page>;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Karten verbessern" back={{ name: 'decks' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }

  const usable = hardestFirst(cards.filter(canImprove));
  const slipping = usable.filter(isLeech);
  const only = onlySlipping && slipping.length > 0;
  const wanted = only ? slipping : usable;
  const picked = wanted.slice(0, MAX_CARDS);

  const hasKey = !!settings.geminiApiKey && !!settings.geminiModel;
  const way = mode ?? (hasKey ? 'gemini' : 'chat');
  const prompt = improvePrompt(deck.name, picked);

  const askGemini = async () => {
    setBusy(true);
    setErrors([]);
    setNothing(false);
    const ac = new AbortController();
    abort.current = ac;
    try {
      const text = await generateCards({ key: settings.geminiApiKey!, model: settings.geminiModel!, prompt, material: {}, signal: ac.signal });
      const r = parseImport(text, { allowEmpty: true });
      if (!r.ok) setErrors(['Gemini hat geantwortet, aber nicht alles passt:', ...r.errors]);
      else if (r.cut) setErrors([GEMINI_CUT]);
      else await take(r.cards);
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
      <p className="text-sm text-muted">Gemini liest deine Karten … bei vielen dauert das ein paar Minuten.</p>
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
      <p className="mt-2 text-sm text-muted">Eine KI macht Vorschläge, du entscheidest bei jeder Karte.</p>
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

      {picked.length === 0 ? (
        <p className="mt-8 text-muted">Hier gibt es noch keine passenden Karten. Karten mit Bild bleiben, wie sie sind.</p>
      ) : (
        <section className="mt-8">
          <h2 className="value">{way === 'chat' ? '1. Karten' : 'Karten'}</h2>
          {slipping.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip disabled={busy} active={!only} onClick={() => setOnlySlipping(false)}>
                Alle ({usable.length})
              </Chip>
              <Chip disabled={busy} active={only} onClick={() => setOnlySlipping(true)}>
                Nur was hakt ({slipping.length})
              </Chip>
            </div>
          )}
          <p className="mt-2 text-sm text-muted">
            {wanted.length > MAX_CARDS
              ? `Die ${MAX_CARDS} schwierigsten von ${wanted.length} Karten`
              : slipping.length > 0
                ? 'Die schwierigsten stehen oben und sind markiert.'
                : wanted.length === 1
                  ? 'Eine Karte'
                  : `Alle ${wanted.length} Karten, die schwierigsten zuerst`}
          </p>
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
            title="2. Prompt kopieren"
            hint="In Claude oder Gemini einfügen und abschicken. Die Karten sind schon dabei."
            prompt={prompt}
            onCopied={() => {
              setNothing(false);
              answer.reset();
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
