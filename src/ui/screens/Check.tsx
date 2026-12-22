import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { parseCheck } from '../../db/importSchema';
import { BATCH } from '../../core/checking';
import { checkPrompt, readCheck, type CheckEntry } from '../../core/check';
import { OWN_WORDS } from '../../core/material';
import { knownTopics } from '../../core/topics';
import { toneOf } from '../../core/tones';
import { checkLabel } from '../labels';
import { readOverview, saveOverview, type StoredOverview } from '../overview';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { hasMaterial, MaterialInput, NO_MATERIAL, useGemini, useWay, WaySwitch } from '../components/Gemini';
import { Header, Page, PrimaryButton, QuietButton, Slab } from '../components/ui';

/** Does the deck cover what the lecture asks for? The app only knows the cards, so a model reads along. */
export function Check({ route, deckId }: { route: Route; deckId: string }) {
  const data = useLiveQuery(async () => {
    const [deck, cards, drafts, settings] = await Promise.all([
      db.decks.get(deckId),
      db.cards.where('deckId').equals(deckId).sortBy('createdAt'),
      db.drafts.where('deckId').equals(deckId).toArray(),
      getSettings(),
    ]);
    return { deck, cards, drafts, settings };
  }, [deckId]);
  const [errors, setErrors] = useState<string[]>([]);
  const [material, setMaterial] = useState(NO_MATERIAL);
  const [result, setResult] = useState<StoredOverview | null>(() => readOverview(deckId));
  const { hasKey, way, setWay } = useWay(data?.settings, `check/${deckId}`);

  const deck = data?.deck;
  const cards = data?.cards ?? [];
  const drafts = data?.drafts ?? [];
  const waiting = drafts.filter((d) => !d.revises);
  const prompt = deck ? checkPrompt(deck, cards, waiting, knownTopics([...cards, ...waiting])) : '';

  const take = async (entries: CheckEntry[]) => {
    const { overview, items, remarks } = readCheck(entries, cards, deckId);
    const { added } = await addDrafts(deckId, items, new Date(), remarks);
    if (!overview && added === 0) return setErrors(['In der Antwort steht nichts Neues. Kopier im Chat die ganze Antwort, von [ bis ].']);
    const next = { topics: overview?.topics ?? [], read: overview?.read ?? [], at: Date.now() };
    saveOverview(deckId, next);
    setMaterial(NO_MATERIAL);
    setResult(next);
    window.scrollTo(0, 0);
  };
  const chat = useChat({
    place: `check/${deckId}`,
    prompt: prompt + OWN_WORDS,
    parse: parseCheck,
    hint: 'Die KI vergleicht dein Material mit deinen Karten und schlägt vor, was fehlt. Füg den Prompt in Claude oder Gemini ein, deine Karten stehen schon drin.',
    attach: 'Kopiert. Im Chat einfügen und Folien, Mitschrift und Skript anhängen, am besten ein Kapitel nach dem anderen. Dann die Antwort hier einfügen.',
    onLeave: () => navigate({ name: 'deck', id: deckId }),
    onCards: take,
    onProblem: setErrors,
  });
  const gemini = useGemini({ settings: data?.settings, prompt, parse: parseCheck, onItems: take, onProblem: setErrors });

  if (!data) return <Page route={route}>{null}</Page>;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Fehlende Karten finden" back={{ name: 'decks' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }

  const again = () => {
    setErrors([]);
    setResult(null);
  };
  const footer = result ? (
    drafts.length > 0 ? (
      <div>
        <PrimaryButton className="w-full" onClick={() => navigate({ name: 'review', deckId })}>
          {checkLabel(drafts.length, BATCH)}
        </PrimaryButton>
        <QuietButton className="mt-1 w-full" onClick={again}>
          Nochmal vergleichen
        </QuietButton>
      </div>
    ) : (
      <PrimaryButton className="w-full" onClick={again}>
        Nochmal vergleichen
      </PrimaryButton>
    )
  ) : way === 'chat' ? (
    chat.footer
  ) : gemini.busy ? (
    gemini.waiting('Gemini liest. Bei viel Material dauert das ein paar Minuten.')
  ) : (
    <PrimaryButton className="w-full" disabled={!hasMaterial(material)} onClick={() => void gemini.ask(material)}>
      Fehlende Karten finden
    </PrimaryButton>
  );
  const gaps = result?.topics.filter((t) => t.state !== 'gut').length ?? 0;

  return (
    <Page route={route} tone={toneOf(deck)} footer={footer}>
      <Slab className="pb-5">
        <Header title="Fehlende Karten finden" back={{ name: 'deck', id: deckId }} />
        <p className="mt-4 text-sm text-muted">{deck.name}</p>
        <p className="headline">
          {!result
            ? `${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'}`
            : result.topics.length === 0
              ? 'Verglichen'
              : gaps === 0
                ? 'Nichts fehlt'
                : `${gaps} von ${result.topics.length} Themen`}
        </p>
        {result && (
          <p className="mt-1 text-sm text-muted">
            {gaps > 0 && (gaps === 1 ? 'hat noch Lücken. ' : 'haben noch Lücken. ')}
            Stand {new Date(result.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}
          </p>
        )}
      </Slab>
      {result ? (
        <Result result={result} />
      ) : (
        <>
          {hasKey && <WaySwitch way={way} onChange={setWay} busy={gemini.busy} />}
          {way === 'chat' ? chat.body : <MaterialInput value={material} onChange={setMaterial} model={data.settings.geminiModel} disabled={gemini.busy} />}
          <Problems errors={errors} />
        </>
      )}
    </Page>
  );
}

const STATE = { fehlt: 'fehlt ganz', teilweise: 'fehlt zum Teil', gut: 'alles da' } as const;
const RANK = { fehlt: 0, teilweise: 1, gut: 2 } as const;

function Result({ result }: { result: StoredOverview }) {
  return (
    <>
      <ul className="mt-2 divide-y divide-line">
        {[...result.topics]
          .sort((a, b) => RANK[a.state] - RANK[b.state])
          .map((t, i) => (
            <li key={i} className="py-3">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={t.state === 'gut' ? '' : 'font-semibold'}>{t.topic}</span>
                <span className="text-sm text-muted">{STATE[t.state]}</span>
              </span>
              {t.state !== 'gut' && t.missing && <span className="mt-1 block text-sm text-muted">{t.missing}</span>}
            </li>
          ))}
      </ul>
      {result.read.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm">Das hat die KI gelesen</h2>
          <ul className="mt-1 text-sm text-muted">
            {result.read.map((r, i) => (
              <li key={i} className="break-words">
                {r}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
