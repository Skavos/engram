import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';
import { openChats, resumeChat } from '../components/ChatExchange';
import { AddButton, Chip, Header, Link, Menu, Notice, noticeAction, Page, Row, Slab } from '../components/ui';
import { NewDeckForm } from './Decks';

type Way = 'import' | 'cardNew' | 'check' | 'improve';

const WAYS: Array<{ way: Way; name: string; how: string }> = [
  { way: 'import', name: 'Aus Skript oder Folien', how: 'Claude oder Gemini macht Vorschläge' },
  { way: 'cardNew', name: 'Selbst schreiben', how: 'Frage, Lückentext oder Bild' },
];

/** For decks that already have cards. They used to be findable only in the menu of a deck. */
const EXISTING: Array<{ way: Way; name: string; how: string }> = [
  { way: 'check', name: 'Fehlende Karten finden', how: 'Vergleicht ein Fach mit deinem Material' },
  { way: 'improve', name: 'Karten verbessern', how: 'Formuliert unklare Karten um' },
];

const importPlace = 'import/';
const isNewCard = (way: Way) => way === 'import' || way === 'cardNew';

/**
 * Where every new card begins. Nothing is chosen in advance: which way, then which deck, and the
 * deck cannot change any more once a prompt for it is out.
 */
export function Create({ route, deckId }: { route: Route; deckId?: string }) {
  const data = useLiveQuery(async () => {
    const [decks, drafts, cards] = await Promise.all([db.decks.orderBy('name').toArray(), db.drafts.toArray(), db.cards.filter((c) => !c.suspended).toArray()]);
    return { decks, waiting: drafts.filter((d) => !deckId || d.deckId === deckId).length, cards: cards.length, filled: new Set(cards.map((c) => c.deckId)) };
  }, [deckId]);
  const [open, setOpen] = useState<Way | null>(null);
  const [adding, setAdding] = useState(false);
  const [chats] = useState(() => openChats(importPlace));

  if (!data) return <Page route={route}>{null}</Page>;
  const { decks, waiting, cards, filled } = data;
  const deck = decks.find((d) => d.id === deckId);
  // Nothing to choose: the deck this was opened from, or the only one there is.
  const given = deck ?? (decks.length === 1 ? decks[0] : undefined);
  const go = (way: Way, id: string) => navigate({ name: way, deckId: id });
  const toAnki = () => navigate({ name: 'anki' });

  const header = (
    // Moving over from Anki happens once or twice: a row while the app is empty, after that in the menu.
    <Header title="Karten erstellen" back={deck && { name: 'deck', id: deck.id }} menu={cards > 0 && !deck && <Menu items={[{ label: 'Aus Anki übernehmen', onSelect: toAnki }]} />} />
  );

  return (
    <Page route={route} tone={deck && toneOf(deck)}>
      {deck ? (
        <Slab className="pb-5">
          {header}
          <p className="headline mt-4 break-words">{deck.name}</p>
        </Slab>
      ) : (
        header
      )}

      <div className="mt-5 space-y-2 empty:hidden">
        {chats.map(({ place, held }) => {
          const of = decks.find((d) => importPlace + d.id === place);
          if (!of || (deck && of !== deck)) return null;
          return (
            <Notice
              key={place}
              action={
                <button
                  type="button"
                  className={noticeAction}
                  onClick={() => {
                    resumeChat(place);
                    go('import', of.id);
                  }}
                >
                  Einfügen
                </button>
              }
            >
              {held ? `Die Antwort für ${of.name} ist noch nicht vollständig.` : `Für ${of.name} fehlt noch die Antwort aus dem Chat.`}
            </Notice>
          );
        })}
        {waiting > 0 && (
          <Notice
            action={
              <Link to={{ name: 'review', deckId: deck?.id }} className={noticeAction}>
                Prüfen
              </Link>
            }
          >
            {waiting === 1 ? '1 Karte wartet' : `${waiting} Karten warten`} aufs Prüfen.
          </Notice>
        )}
      </div>

      <div className="mt-3">
        {[...WAYS, ...(deck ? (filled.has(deck.id) ? EXISTING : []) : filled.size > 0 ? EXISTING : [])].map(({ way, name, how }) => (
          <Row
            key={way}
            stacked
            name={name}
            value={how}
            open={given ? undefined : open === way}
            onToggle={() => {
              if (given) return go(way, given.id);
              setAdding(decks.length === 0);
              setOpen((o) => (o === way ? null : way));
            }}
          >
            {adding ? (
              <NewDeckForm onDone={() => (setAdding(false), setOpen(null))} onCreated={(id) => go(way, id)} />
            ) : (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Für welches Fach?">
                {decks.filter((d) => isNewCard(way) || filled.has(d.id)).map((d) => (
                  <Chip key={d.id} tone={toneOf(d)} onClick={() => go(way, d.id)}>
                    {d.name}
                  </Chip>
                ))}
                {isNewCard(way) && <AddButton onClick={() => setAdding(true)}>Neues Fach</AddButton>}
              </div>
            )}
          </Row>
        ))}
        {cards === 0 && <Row stacked name="Aus Anki übernehmen" value="Mit Lernstand und Bildern" onToggle={toAnki} />}
      </div>
    </Page>
  );
}
