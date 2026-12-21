import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { newTopics, pretestQueue } from '../../core/pretest';
import type { Card } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Chip, Header, Menu, Page, PrimaryButton, QuietButton, TextArea } from '../components/ui';
import { navigate, type Route } from '../router';

/**
 * „Vorab raten“ (Pretesting, Richland, Kornell & Kao 2009): before the lecture, try the new cards
 * of a topic once. Guessing wrong is fine – it primes what to listen for. Nothing is rated; the
 * cards stay new and are learned as usual in the sprint.
 */
export function Pretest({ route, deckId }: { route: Route; deckId: string }) {
  const deck = useLiveQuery(() => db.decks.get(deckId), [deckId]);
  const cards = useLiveQuery(() => db.cards.where('deckId').equals(deckId).toArray(), [deckId]);
  const topics = useMemo(() => (cards ? newTopics(cards) : []), [cards]);
  const [topic, setTopic] = useState<string | null | undefined>(undefined);
  const [run, setRun] = useState<Card[] | null>(null);
  const [pos, setPos] = useState(0);

  if (deck === undefined || !cards) return <Page route={route}>{null}</Page>;
  if (deck === null) return null;

  if (run && pos < run.length) {
    return (
      <PretestCard
        key={run[pos]!.id}
        card={run[pos]!}
        progress={pos / run.length}
        onNext={() => setPos((p) => p + 1)}
        onQuit={() => setPos(run.length)}
      />
    );
  }

  if (run) {
    return (
      <Page
        route={route}
        nav={false}
        footer={
          <PrimaryButton className="w-full" onClick={() => navigate({ name: 'deck', id: deckId }, { replace: true })}>
            Fertig
          </PrimaryButton>
        }
      >
        <div className="pt-16">
          <p className="text-sm text-faint break-words">{deck.name}</p>
          <h1 className="mt-1 font-read text-3xl">Vorab geraten.</h1>
          <p className="mt-2 text-muted">
            {pos} {pos === 1 ? 'Karte' : 'Karten'} – in der Vorlesung hörst du jetzt genauer hin. Gelernt werden sie wie
            gewohnt im Sprint.
          </p>
        </div>
      </Page>
    );
  }

  // Default: the first topic not learned yet – usually the next lecture's.
  const chosen = topic === undefined ? topics[0]?.topic : topic;
  const queue = topics.length > 0 ? pretestQueue(cards, chosen) : [];

  return (
    <Page
      route={route}
      nav={false}
      footer={
        topics.length > 0 && (
          <PrimaryButton className="w-full" onClick={() => setRun(queue)}>
            Los ({queue.length} {queue.length === 1 ? 'Karte' : 'Karten'})
          </PrimaryButton>
        )
      }
    >
      <Header title="Vorab raten" back={{ name: 'deck', id: deckId }} />
      <p className="mt-2 text-muted">Vor der Vorlesung: neue Karten einmal raten. Auch falsch Raten hilft beim Lernen.</p>
      {topics.length === 0 ? (
        <p className="mt-8 text-muted">In diesem Fach sind gerade alle Karten schon gelernt.</p>
      ) : (
        topics.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Thema wählen">
            {topics.map((t) => (
              <Chip key={t.topic ?? ''} active={chosen === t.topic} onClick={() => setTopic(t.topic)}>
                {t.topic ?? 'Ohne Thema'} · {t.count}
              </Chip>
            ))}
          </div>
        )
      )}
    </Page>
  );
}

function PretestCard({
  card,
  progress,
  onNext,
  onQuit,
}: {
  card: Card;
  progress: number;
  onNext: () => void;
  onQuit: () => void;
}) {
  const [guess, setGuess] = useState('');
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  return (
    <div className="flex min-h-full flex-col">
      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col px-6">
        <h1 className="sr-only">Vorab raten</h1>
        <div className="flex items-center gap-3 pt-2">
          <div
            className="h-1 flex-1 overflow-hidden rounded-full bg-sunk"
            role="progressbar"
            aria-label="Fortschritt"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className="h-full rounded-full bg-[var(--progress)]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <Menu items={[{ label: 'Raten beenden', onSelect: onQuit }]} />
        </div>
        <div className="fade-in flex-1 pb-6">
          <p className="mb-2 text-xs uppercase tracking-wider text-faint">Raten</p>
          <CardPrompt card={card} successes={0} />
          {revealed && (
            <div className="fade-in mt-6 border-t border-line pt-6">
              {guess.trim() && <p className="mb-4 text-sm text-faint">Dein Tipp: {guess.trim()}</p>}
              <CardAnswer card={card} successes={0} />
            </div>
          )}
        </div>
      </main>
      <footer className="sticky bottom-0 bg-paper/95 pb-[var(--edge-bottom)] backdrop-blur">
        <div className="mx-auto w-full max-w-measure px-6 pt-3">
          {!revealed ? (
            <>
              <TextArea
                rows={1}
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                placeholder="Deine Vermutung (optional)"
                aria-label="Deine Vermutung"
                className="mb-3"
              />
              <PrimaryButton big className="w-full" onClick={() => setRevealed(true)}>
                Lösung zeigen
              </PrimaryButton>
            </>
          ) : (
            <>
              <PrimaryButton big className="fade-in w-full" onClick={onNext}>
                Weiter
              </PrimaryButton>
              <QuietButton className="w-full" onClick={onQuit}>
                Beenden
              </QuietButton>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
