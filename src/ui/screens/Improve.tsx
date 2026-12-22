import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { GEMINI_CUT, GeminiError, generateCards } from '../../ai/gemini';
import { cardsToImprove, improvePrompt, MAX_CARDS } from '../../core/improve';
import { isLeech } from '../../core/leech';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { Chip, Header, Link, Notice, noticeAction, Page, PrimaryButton, QuietButton, Segmented, Slab } from '../components/ui';

export function Improve({ route, deckId }: { route: Route; deckId: string }) {
  const deck = useLiveQuery(async () => (await db.decks.get(deckId)) ?? null, [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const waiting = useLiveQuery(async () => new Set((await db.drafts.where('deckId').equals(deckId).toArray()).flatMap((d) => d.revises ?? [])), [deckId]);
  const settings = useLiveQuery(() => getSettings());
  const [onlySlipping, setOnlySlipping] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [nothing, setNothing] = useState(false);
  const [mode, setMode] = useState<'gemini' | 'chat' | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  const take = async (answer: ImportCard[]) => {
    const { added } = await addDrafts(deckId, answer);
    if (added > 0) navigate({ name: 'review' });
    else setNothing(true);
  };
  const usable = cardsToImprove(cards ?? [], waiting ?? new Set());
  const slipping = usable.filter(isLeech);
  const only = onlySlipping && slipping.length > 0;
  const wanted = only ? slipping : usable;
  const picked = wanted.slice(0, MAX_CARDS);
  const prompt = improvePrompt(deck?.name ?? '', picked);

  const chat = useChat({
    place: `improve/${deckId}`,
    prompt,
    hint: 'Füg den Prompt in Claude oder Gemini ein, die Karten sind schon dabei. Die Antwort fügst du dann hier ein.',
    attach: 'Kopiert. Jetzt im Chat einfügen und abschicken, dann die Antwort kopieren und hier einfügen.',
    allowEmpty: true,
    onLeave: () => navigate({ name: 'deck', id: deckId }),
    onCards: take,
    onProblem: (e) => {
      setNothing(false);
      setErrors(e);
    },
  });

  if (!cards || !waiting || !settings || deck === undefined) return <Page route={route}>{null}</Page>;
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
    chat.footer
  ) : busy ? (
    <div className="text-center">
      <p className="text-sm text-muted">Gemini liest. Bei vielen Karten dauert das ein paar Minuten.</p>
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
      <Slab className="pb-5">
        <Header title="Karten verbessern" back={{ name: 'deck', id: deckId }} />
        <p className="mt-4 text-sm text-muted">{deck.name}</p>
        <p className="headline">{picked.length === 1 ? '1 Karte' : `${picked.length || 'Keine'} Karten`}</p>
        <p className="mt-1 text-sm text-muted">
          {picked.length === 0
            ? waiting.size > 0
              ? 'Prüf erst die Vorschläge, die schon da sind.'
              : 'Karten mit Bild bleiben, wie sie sind.'
            : wanted.length > MAX_CARDS
              ? `Die schwierigsten von ${wanted.length}`
              : wanted.length > 1 && 'Die schwierigsten zuerst'}
        </p>
      </Slab>

      {waiting.size > 0 && (
        <div className="mt-5">
          <Notice
            action={
              <Link to={{ name: 'review' }} className={noticeAction}>
                Prüfen
              </Link>
            }
          >
            {waiting.size === 1 ? '1 Karte mit Vorschlag wartet' : `${waiting.size} Karten mit Vorschlag warten`} schon aufs Prüfen.
          </Notice>
        </div>
      )}
      {slipping.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Chip disabled={busy} active={!only} onClick={() => setOnlySlipping(false)}>
            Alle {usable.length}
          </Chip>
          <Chip disabled={busy} active={only} onClick={() => setOnlySlipping(true)}>
            Nur was hakt ({slipping.length})
          </Chip>
        </div>
      )}
      {hasKey && picked.length > 0 && (
        <Segmented
          className="mt-5"
          label="Weg wählen"
          value={way}
          onChange={setMode}
          options={[
            { value: 'gemini', label: 'Mit Gemini', disabled: busy },
            { value: 'chat', label: 'Über Chat', disabled: busy },
          ]}
        />
      )}
      {nothing && (
        <div className="mt-5" role="status">
          <Notice>Nichts zu verbessern. Die Karten bleiben, wie sie sind.</Notice>
        </div>
      )}
      {picked.length > 0 &&
        (way === 'chat' ? chat.body : <p className="mt-5 text-sm text-muted">Geht an Google ({settings.geminiModel}).</p>)}
      <Problems errors={errors} />
    </Page>
  );
}
