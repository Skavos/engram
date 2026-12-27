import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { getSettings, whyOf } from '../../db/repo';
import { addDays, learningDayKey } from '../../core/time';
import { toneOf } from '../../core/tones';
import type { Card } from '../../core/types';
import type { Verdict, Why as Reasons } from '../../core/why';
import { timeLabel } from '../labels';
import { loadDayContext, timeAdvice } from '../plan';
import { navigate, type Route } from '../router';
import { CardList } from '../components/TopicList';
import { Header, Page, PrimaryButton, SecondaryButton, Slab } from '../components/ui';

const pct = (v: number) => `${Math.round(v * 100)}\u00a0%`;
const dayFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

function dayName(key: string, now: Date): string {
  if (key === learningDayKey(now)) return 'Heute';
  return key === learningDayKey(addDays(now, -1)) ? 'Gestern' : `Am ${dayFmt.format(new Date(`${key}T12:00`))}`;
}

function headline(w: Reasons, day: string): string {
  const texts: Record<Verdict, string> = {
    few: 'Noch zu früh.',
    fine: 'Alles wie erwartet.',
    better: 'Besser als erwartet.',
    day: day === 'Heute' ? 'Eher am heutigen Tag.' : 'Eher am letzten Tag.',
    cards: w.tough.length === 1 ? 'Eher an 1 Karte.' : `Eher an ${w.tough.length} Karten.`,
    topic: `Eher an „${w.topic}“.`,
    deck: 'Eher am ganzen Fach.',
    time: 'Eher an der Lernzeit.',
  };
  return texts[w.verdict];
}

/** What follows from it: one sentence, and only what helps with exactly this reason. */
function advice(w: Reasons): string {
  const texts: Record<Verdict, string> = {
    few: 'Nach etwa 30 Wiederholungen lässt sich etwas dazu sagen.',
    fine: `So viel zu vergessen ist eingeplant: etwa ${Math.round((1 - w.expected) * 100)} von 100 Karten.`,
    better: 'Du weißt mehr, als Recall erwartet hat.',
    day: 'An den anderen Tagen lief es besser. Was fehlte, kommt am nächsten Lerntag wieder.',
    cards: 'Umformulieren hilft bei ihnen meist mehr als wiederholen.',
    topic: 'Oft sind sich die Karten eines Themas zu ähnlich. Umformulieren hilft dann mehr als wiederholen.',
    deck: 'Du vergisst es schneller, als Recall erwartet. Sag die Antwort laut oder schreib sie auf, bevor du aufdeckst.',
    time: 'Die Karten kamen oft später dran als geplant. Mehr Lerntage helfen hier am meisten.',
  };
  return texts[w.verdict];
}

/**
 * „Woran hakt es?“ (core/why): the reason as headline, below it every reason that was checked, with its
 * number, so that one can see why it is this one and not another.
 */
export function Why({ route, deckId }: { route: Route; deckId: string }) {
  const [now] = useState(() => new Date());
  const data = useLiveQuery(async () => {
    const [deck, why, settings] = await Promise.all([db.decks.get(deckId), whyOf(deckId, now), getSettings()]);
    const cards = (await db.cards.bulkGet(why.tough.map((c) => c.id))).filter((c) => !!c) as Card[];
    return { deck, why, settings, cards };
  }, [deckId]);
  const [more, setMore] = useState<{ text: string | null; enough: boolean } | null>(null);

  const minutes = data?.settings.dailyMinutes;
  useEffect(() => {
    if (minutes === undefined) return;
    const stop = new AbortController();
    void loadDayContext().then(async (ctx) => {
      const advice = await timeAdvice(ctx, stop.signal);
      // „Reichen“ rests on the expected forgetting – not said where the deck is forgotten faster than that.
      if (advice && !stop.signal.aborted) setMore({ text: timeLabel(minutes, advice), enough: advice.minutes <= minutes });
    });
    return () => stop.abort();
  }, [deckId, minutes]);

  const back: Route = { name: 'deck', id: deckId };
  if (!data) return <Page route={route}>{null}</Page>;
  const { deck, why, cards } = data;
  if (!deck) {
    return (
      <Page route={route}>
        <Header title="Woran hakt es?" back={{ name: 'decks' }} />
        <p className="mt-8 text-muted">Dieses Fach gibt es nicht mehr.</p>
      </Page>
    );
  }
  const day = why.last ? dayName(why.last.day, now) : '';
  const usual = why.last && Math.round(why.last.usual);
  const improve = () => navigate({ name: 'improve', deckId, slipping: cards.length > 0 });

  const rows: Array<{ label: string; value: string; note: string }> = why.verdict === 'few' ? [] : [
    {
      label: day,
      value: `${why.last!.known} von ${why.last!.n} gewusst`,
      note: `An anderen Tagen wären es etwa ${usual} gewesen.`,
    },
    {
      label: 'Einzelne Karten',
      value: cards.length ? `${cards.length} ${cards.length === 1 ? 'hakt' : 'haken'}` : 'keine auffällig',
      note: cards.length ? `Auf sie fallen ${pct(why.toughShare)} aller Fehler.` : 'Die Fehler verteilen sich auf viele Karten.',
    },
    ...(why.topic ? [{ label: 'Thema', value: why.topic, note: 'Hier fehlt deutlich mehr als bei den anderen Themen.' }] : []),
    { label: 'Ganzes Fach', value: `${pct(why.known)} gewusst`, note: `In den letzten 4 Wochen. Erwartet waren ${pct(why.expected)}.` },
    {
      label: 'Lernzeit',
      value: why.verdict === 'time' ? 'oft zu spät dran' : 'meist rechtzeitig dran',
      note: [why.verdict === 'time' && `Im Schnitt ${Math.round(why.late.days)} Tage später als geplant.`, more?.enough && why.verdict === 'deck' ? null : more?.text].filter(Boolean).join(' '),
    },
  ];

  const footer =
    why.verdict === 'cards' || why.verdict === 'topic' ? (
      <PrimaryButton className="w-full" onClick={improve}>
        Karten verbessern
      </PrimaryButton>
    ) : why.verdict === 'deck' ? (
      <SecondaryButton className="w-full" onClick={improve}>
        Karten verbessern
      </SecondaryButton>
    ) : undefined;

  return (
    <Page route={route} tone={toneOf(deck)} footer={footer}>
      <Slab className="pb-6">
        <Header title="Woran hakt es?" back={back} onBack={history.length > 1 ? () => history.back() : undefined} />
        <p className="mt-4 text-sm text-muted">{deck.name}</p>
        <h2 className="headline">{headline(why, day)}</h2>
        <p className="mt-2">{advice(why)}</p>
      </Slab>
      {rows.length > 0 && (
        <dl className="mt-6 space-y-5">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-4">
              <dt>{r.label}</dt>
              <dd className="value text-right">{r.value}</dd>
              {r.note && <dd className="w-full text-sm text-muted">{r.note}</dd>}
            </div>
          ))}
        </dl>
      )}
      {cards.length > 0 && (
        <div className="mt-8">
          <p className="text-sm text-muted">Am häufigsten vergessen zuerst</p>
          <CardList cards={cards} slipping={new Map()} topics />
        </div>
      )}
    </Page>
  );
}
