import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { cardsToImprove, improvePrompt, MAX_CARDS, oftenForgotten } from '../../core/improve';
import { isLeech } from '../../core/leech';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { useGemini, useWay, WaySwitch } from '../components/Gemini';
import { Chip, Header, Link, Notice, noticeAction, Page, PrimaryButton, Slab } from '../components/ui';

export function Improve({ route, deckId }: { route: Route; deckId: string }) {
  const deck = useLiveQuery(async () => (await db.decks.get(deckId)) ?? null, [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const forgotten = useLiveQuery(async () => {
    const own = await db.cards.where('deckId').equals(deckId).toArray();
    return oftenForgotten(own, await db.reviewLogs.where('cardId').anyOf(own.map((c) => c.id)).toArray());
  }, [deckId]);
  const waiting = useLiveQuery(async () => new Set((await db.drafts.where('deckId').equals(deckId).toArray()).flatMap((d) => d.revises ?? [])), [deckId]);
  const settings = useLiveQuery(() => getSettings());
  const [onlySlipping, setOnlySlipping] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [nothing, setNothing] = useState(false);
  const { hasKey, way, setWay } = useWay(settings);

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
  const prompt = improvePrompt(deck?.name ?? '', picked, forgotten ?? new Map());

  const parse = (raw: string) => parseImport(raw, { allowEmpty: true });
  const problem = (e: string[]) => {
    setNothing(false);
    setErrors(e);
  };

  const chat = useChat({
    place: `improve/${deckId}`,
    prompt,
    hint: 'Füg den Prompt in Claude oder Gemini ein, die Karten sind schon dabei. Die Antwort fügst du dann hier ein.',
    attach: 'Kopiert. Jetzt im Chat einfügen und abschicken, dann die Antwort kopieren und hier einfügen.',
    parse,
    onLeave: () => navigate({ name: 'deck', id: deckId }),
    onCards: take,
    onProblem: problem,
  });
  const gemini = useGemini({ settings, prompt, parse, onItems: take, onProblem: problem });

  if (!cards || !forgotten || !waiting || !settings || deck === undefined) return <Page route={route}>{null}</Page>;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Karten verbessern" back={{ name: 'decks' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }

  const footer = !picked.length ? undefined : way === 'chat' ? (
    chat.footer
  ) : gemini.busy ? (
    gemini.waiting('Gemini liest. Bei vielen Karten dauert das ein paar Minuten.')
  ) : (
    <PrimaryButton className="w-full" onClick={() => void gemini.ask()}>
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
              ? `Die schwierigsten von ${wanted.length}. Prüfen musst du nur, was sich ändert.`
              : 'Prüfen musst du nur, was sich ändert.'}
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
          <Chip disabled={gemini.busy} active={!only} onClick={() => setOnlySlipping(false)}>
            Alle {usable.length}
          </Chip>
          <Chip disabled={gemini.busy} active={only} onClick={() => setOnlySlipping(true)}>
            Hakt immer wieder ({slipping.length})
          </Chip>
        </div>
      )}
      {hasKey && picked.length > 0 && <WaySwitch way={way} onChange={setWay} busy={gemini.busy} />}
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
