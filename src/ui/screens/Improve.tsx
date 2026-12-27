import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings, slippingOf } from '../../db/repo';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { cardsToImprove, improvePrompt, MAX_CARDS } from '../../core/improve';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { useGemini, useWay, WaySwitch } from '../components/Gemini';
import { Chip, Header, Link, Notice, noticeAction, Page, PrimaryButton, Slab } from '../components/ui';

export function Improve({ route, deckId, slipping: only }: { route: Route; deckId: string; slipping?: boolean }) {
  const deck = useLiveQuery(async () => (await db.decks.get(deckId)) ?? null, [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const slips = useLiveQuery(async () => slippingOf(await db.cards.where('deckId').equals(deckId).toArray()), [deckId]);
  const waiting = useLiveQuery(async () => new Set((await db.drafts.where('deckId').equals(deckId).toArray()).flatMap((d) => d.revises ?? [])), [deckId]);
  const settings = useLiveQuery(() => getSettings());
  const [scope, setScope] = useState<'active' | 'slipping' | 'all'>(only ? 'slipping' : 'active');
  const [errors, setErrors] = useState<string[]>([]);
  const [nothing, setNothing] = useState(false);
  const { hasKey, way, setWay } = useWay(settings, `improve/${deckId}`);

  const take = async (answer: ImportCard[]) => {
    const { added } = await addDrafts(deckId, answer);
    if (added > 0) navigate({ name: 'review', deckId });
    else setNothing(true);
  };
  const usable = cardsToImprove(cards ?? [], waiting ?? new Set(), slips ?? new Map());
  const slipping = usable.filter((c) => slips?.has(c.id));
  // Opened for the ones that slip, but none is left (improved meanwhile): all of them.
  const shown = scope === 'slipping' && !slipping.length ? 'active' : scope;
  const all = cardsToImprove(cards ?? [], waiting ?? new Set(), slips ?? new Map(), true);
  const wanted = { active: usable, slipping, all }[shown];
  const picked = wanted.slice(0, MAX_CARDS);
  const prompt = improvePrompt(deck?.name ?? '', picked, slips ?? new Map());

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

  const choose = (s: typeof scope) => {
    if (s === shown) return;
    setScope(s);
    chat.restart();
  };

  if (!cards || !slips || !waiting || !settings || deck === undefined) return <Page route={route}>{null}</Page>;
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
        {picked.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            {waiting.size > 0 ? 'Prüf erst die Vorschläge, die schon da sind.' : 'Karten mit Bild bleiben, wie sie sind.'}
          </p>
        ) : (
          wanted.length > MAX_CARDS && <p className="mt-1 text-sm text-muted">Von {wanted.length}, die schwierigsten zuerst.</p>
        )}
      </Slab>

      {waiting.size > 0 && (
        <div className="mt-5">
          <Notice
            action={
              <Link to={{ name: 'review', deckId }} className={noticeAction}>
                Prüfen
              </Link>
            }
          >
            {waiting.size === 1 ? '1 Karte mit Vorschlag wartet' : `${waiting.size} Karten mit Vorschlag warten`} schon aufs Prüfen.
          </Notice>
        </div>
      )}
      {(slipping.length > 0 || all.length > usable.length) && (
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Welche Karten">
          <Chip disabled={gemini.busy || chat.unfinished} active={shown === 'active'} onClick={() => choose('active')}>
            Alle {usable.length}
          </Chip>
          {slipping.length > 0 && (
            <Chip disabled={gemini.busy || chat.unfinished} active={shown === 'slipping'} onClick={() => choose('slipping')}>
              Immer wieder vergessen ({slipping.length})
            </Chip>
          )}
          {all.length > usable.length && (
            <Chip disabled={gemini.busy || chat.unfinished} active={shown === 'all'} onClick={() => choose('all')}>
              Mit ausgesetzten ({all.length})
            </Chip>
          )}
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
