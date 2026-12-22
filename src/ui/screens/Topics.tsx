import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, setTopics } from '../../db/repo';
import { parseTopics } from '../../db/importSchema';
import { OWN_WORDS } from '../../core/material';
import { planTopics, topicsPrompt, type TopicAnswer, type TopicPlan } from '../../core/topics';
import { toneOf } from '../../core/tones';
import { plainPreview } from '../markdown';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { useGemini, useWay, WaySwitch } from '../components/Gemini';
import { Header, Page, PrimaryButton, QuietButton, Row, Slab } from '../components/ui';

/** Gives all cards of a deck consistent topics. Nothing changes before the new order was looked at. */
export function Topics({ route, deckId }: { route: Route; deckId: string }) {
  const data = useLiveQuery(async () => {
    const [deck, cards, settings] = await Promise.all([db.decks.get(deckId), db.cards.where('deckId').equals(deckId).sortBy('createdAt'), getSettings()]);
    return { deck, cards, settings };
  }, [deckId]);
  const [errors, setErrors] = useState<string[]>([]);
  const [plan, setPlan] = useState<TopicPlan | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { hasKey, way, setWay } = useWay(data?.settings, `topics/${deckId}`);

  const deck = data?.deck;
  const cards = data?.cards ?? [];
  const prompt = deck ? topicsPrompt(deck.name, cards) : '';
  const take = async (answer: TopicAnswer[]) => {
    const next = planTopics(answer, cards);
    if (next.topics.length === 0) return setErrors(['Die Antwort passt nicht zu den Karten in diesem Fach. Kopier den Prompt nochmal.']);
    setPlan(next);
    window.scrollTo(0, 0);
  };
  const chat = useChat({
    place: `topics/${deckId}`,
    prompt: prompt + OWN_WORDS,
    parse: parseTopics,
    hint: 'Füg den Prompt in Claude oder Gemini ein, die Karten sind schon dabei. Eine Gliederung der Vorlesung hilft, muss aber nicht sein.',
    attach: 'Kopiert. Jetzt im Chat einfügen und abschicken, dann die Antwort kopieren und hier einfügen.',
    onLeave: () => navigate({ name: 'deck', id: deckId }),
    onCards: take,
    onProblem: setErrors,
  });
  const gemini = useGemini({ settings: data?.settings, prompt, parse: parseTopics, onItems: take, onProblem: setErrors });

  if (!data) return <Page route={route}>{null}</Page>;
  if (!deck || cards.length === 0) {
    return (
      <Page route={route}>
        <Header title="Themen aufräumen" back={deck ? { name: 'deck', id: deckId } : { name: 'decks' }} />
        <p className="mt-8 text-muted">{deck ? 'Hier sind noch keine Karten.' : 'Dieses Fach gibt es nicht mehr.'}</p>
      </Page>
    );
  }

  const byId = new Map(cards.map((c) => [c.id, c]));
  const footer = plan ? (
    <div>
      <PrimaryButton className="w-full" onClick={() => void setTopics(plan.topics).then(() => navigate({ name: 'deck', id: deckId }))}>
        So übernehmen
      </PrimaryButton>
      <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'deck', id: deckId })}>
        Alles lassen
      </QuietButton>
    </div>
  ) : way === 'chat' ? (
    chat.footer
  ) : gemini.busy ? (
    gemini.waiting('Gemini liest, meist unter einer Minute.')
  ) : (
    <PrimaryButton className="w-full" onClick={() => void gemini.ask()}>
      Themen vorschlagen
    </PrimaryButton>
  );

  return (
    <Page route={route} tone={toneOf(deck)} footer={footer}>
      <Slab className="pb-5">
        <Header title="Themen aufräumen" back={{ name: 'deck', id: deckId }} />
        <p className="mt-4 text-sm text-muted">{deck.name}</p>
        <p className="headline">
          {plan ? `${plan.topics.length} ${plan.topics.length === 1 ? 'Thema' : 'Themen'}` : `${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'}`}
        </p>
        {plan && plan.missing > 0 && (
          <p className="mt-1 text-sm text-muted">{plan.missing === 1 ? '1 Karte bleibt, wie sie ist.' : `${plan.missing} Karten bleiben, wie sie sind.`}</p>
        )}
      </Slab>
      {plan ? (
        <div className="mt-2">
          {plan.topics.map((t) => (
            <Row
              key={t.name}
              small
              name={t.name}
              value={t.ids.length === 1 ? '1 Karte' : `${t.ids.length} Karten`}
              open={open === t.name}
              onToggle={() => setOpen((o) => (o === t.name ? null : t.name))}
            >
              <ul className="space-y-2 text-sm text-muted">
                {t.ids.map((id) => (
                  <li key={id}>{plainPreview(byId.get(id)?.front ?? '', 90)}</li>
                ))}
              </ul>
            </Row>
          ))}
        </div>
      ) : (
        <>
          {hasKey && <WaySwitch way={way} onChange={setWay} busy={gemini.busy} />}
          {way === 'chat' ? chat.body : <p className="mt-5 text-sm text-muted">Geht an Google ({data.settings.geminiModel}).</p>}
          <Problems errors={errors} />
        </>
      )}
    </Page>
  );
}
