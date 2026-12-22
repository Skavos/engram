import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts, getSettings } from '../../db/repo';
import { importPrompt, parseImport, type ImportCard } from '../../db/importSchema';
import { OWN_WORDS } from '../../core/material';
import { knownTopics } from '../../core/topics';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { Problems, useChat } from '../components/ChatExchange';
import { hasMaterial, MaterialInput, NO_MATERIAL, useGemini, useWay, WaySwitch } from '../components/Gemini';
import { Header, Page, PrimaryButton, Slab } from '../components/ui';

/** Cards from lecture material. The deck is part of the address: a prompt always belongs to the deck shown. */
export function Import({ route, deckId }: { route: Route; deckId: string }) {
  // In one go, so the prompt never goes out without the cards that are there.
  const data = useLiveQuery(async () => {
    const [deck, cards, drafts, settings] = await Promise.all([
      db.decks.get(deckId),
      db.cards.where('deckId').equals(deckId).sortBy('createdAt'),
      db.drafts.where('deckId').equals(deckId).sortBy('importedAt'),
      getSettings(),
    ]);
    // Cards and what still waits: several imports then use the same topics and nothing comes twice.
    return { deck, settings, have: [...cards, ...drafts.filter((d) => !d.revises)] };
  }, [deckId]);
  const [errors, setErrors] = useState<string[]>([]);
  const [material, setMaterial] = useState(NO_MATERIAL);
  const { hasKey, way, setWay } = useWay(data?.settings, `import/${deckId}`);

  const toDrafts = async (cards: ImportCard[]) => {
    if (cards.length === 0) return setErrors(['Die KI hat nichts gefunden, was noch fehlt.']);
    const { added } = await addDrafts(deckId, cards);
    if (added === 0) return setErrors([cards.length === 1 ? 'Diese Karte hast du schon.' : 'Diese Karten hast du alle schon.']);
    setMaterial(NO_MATERIAL);
    navigate({ name: 'review', deckId });
  };

  const leave = () => (history.length > 1 ? history.back() : navigate({ name: 'create' }));
  const deck = data?.deck;
  const have = data?.have ?? [];
  const topics = knownTopics(have).length;
  const prompt = importPrompt(deck?.kind, have, deck?.name);
  const inside = topics > 1 ? `Deine Karten und ${topics} Themen` : 'Deine Karten';
  const parse = (raw: string) => parseImport(raw, { allowEmpty: have.length > 0 });
  const chat = useChat({
    place: `import/${deckId}`,
    prompt: prompt + OWN_WORDS,
    parse,
    hint: `Füg den Prompt in Claude oder Gemini ein und häng Folien, Mitschrift oder Skript an.${have.length > 0 ? ` ${inside} stehen schon drin, damit nichts doppelt kommt.` : ''}`,
    attach: 'Kopiert. Im Chat einfügen, Dateien anhängen und dazuschreiben oder sprechen, was neu oder wichtig ist. Dann die Antwort hier einfügen.',
    onCards: toDrafts,
    onProblem: setErrors,
    onLeave: leave,
  });

  const gemini = useGemini({ settings: data?.settings, prompt, parse, onItems: toDrafts, onProblem: setErrors });

  if (!data) return <Page route={route}>{null}</Page>;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Aus Skript oder Folien" back={{ name: 'create' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }

  const footer =
    way === 'gemini' ? (
      gemini.busy ? (
        gemini.waiting('Gemini liest, meist unter einer Minute.')
      ) : (
        <PrimaryButton className="w-full" disabled={!hasMaterial(material)} onClick={() => void gemini.ask(material)}>
          Karten erstellen
        </PrimaryButton>
      )
    ) : (
      chat.footer
    );

  return (
    <Page route={route} tone={toneOf(deck)} footer={footer}>
      <Slab className="pb-5">
        <Header title="Aus Skript oder Folien" back={{ name: 'create' }} onBack={leave} />
        <p className="headline mt-4 break-words">{deck.name}</p>
      </Slab>
      {hasKey && <WaySwitch way={way} onChange={setWay} busy={gemini.busy} />}
      {way === 'gemini' ? (
        <MaterialInput value={material} onChange={setMaterial} model={data.settings.geminiModel} disabled={gemini.busy} />
      ) : (
        chat.body
      )}
      <Problems errors={errors} />
    </Page>
  );
}
