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
import { AddButton, Chip, Header, Link, Menu, Notice, noticeAction, Page, PrimaryButton, Slab } from '../components/ui';
import { NewDeckForm } from './Decks';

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
  const [material, setMaterial] = useState(NO_MATERIAL);
  const { hasKey, way, setWay } = useWay(settings);

  const target = decks?.some((d) => d.id === picked) ? picked : decks?.length === 1 ? decks[0]!.id : undefined;
  const toDrafts = async (cards: ImportCard[]) => {
    if (cards.length === 0) return setErrors(['Die KI hat nichts gefunden, was noch fehlt.']);
    const { added } = await addDrafts(target!, cards);
    if (added === 0) return setErrors([cards.length === 1 ? 'Diese Karte hast du schon.' : 'Diese Karten hast du alle schon.']);
    setMaterial(NO_MATERIAL);
    navigate({ name: 'review' });
  };

  const back: Route = deckId ? { name: 'deck', id: deckId } : { name: 'home' };
  const deck = decks?.find((d) => d.id === target);
  // Cards and what still waits: several imports then use the same topics and nothing comes twice.
  const have =
    useLiveQuery(
      async () =>
        target
          ? [...(await db.cards.where('deckId').equals(target).sortBy('createdAt')), ...(await db.drafts.where('deckId').equals(target).sortBy('importedAt')).filter((d) => !d.revises)]
          : [],
      [target],
    ) ?? [];
  const topics = knownTopics(have).length;
  const prompt = importPrompt(deck?.kind, have);
  const inside = topics > 1 ? `Deine Karten und ${topics} Themen` : 'Deine Karten';
  const parse = (raw: string) => parseImport(raw, { allowEmpty: have.length > 0 });
  const chat = useChat({
    place: 'import',
    prompt: prompt + OWN_WORDS,
    parse,
    hint: `${have.length > 0 ? `${inside} stehen schon im Prompt, damit nichts doppelt kommt. ` : ''}Füg ihn in Claude oder Gemini ein und häng Folien, Mitschrift oder Skript an.`,
    attach: 'Kopiert. Im Chat einfügen, Dateien anhängen und dazuschreiben oder sprechen, was neu oder wichtig ist. Dann die Antwort hier einfügen.',
    onCards: toDrafts,
    onProblem: setErrors,
    onLeave: () => navigate(back),
    check: () => (target ? null : NO_DECK),
  });

  const gemini = useGemini({ settings, prompt, parse, onItems: toDrafts, onProblem: setErrors });

  if (!decks || !settings || cardCount === undefined) return <Page route={route}>{null}</Page>;

  const choose = choosing || !target;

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
      {hasKey && !choose && <WaySwitch way={way} onChange={setWay} busy={gemini.busy} />}

      {choose ? null : way === 'gemini' ? (
        <MaterialInput value={material} onChange={setMaterial} model={settings.geminiModel} disabled={gemini.busy} />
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
