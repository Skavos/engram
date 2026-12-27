import { useEffect, useState } from 'react';
import { cardsPerMinute } from '../../core/goal';
import { BALANCE_DAYS, learningBalance, overall, type LearningBalance, type Overall } from '../../core/metrics';
import { reportText } from '../../core/report';
import { isNew } from '../../core/scheduler';
import { addDays, calendarDaysBetween, learningDayStart } from '../../core/time';
import { judgedAnswers } from '../../core/why';
import { db } from '../../db/db';
import { getSettings, logsSince, recentLogs, slippingOf, whyOf } from '../../db/repo';
import { getCloud } from '../cloudSync';
import { copyText } from '../copy';
import { cardCount } from '../labels';
import { amountAdvice, deckExam, loadDayContext } from '../plan';
import type { Route } from '../router';
import { FEATURES, PLACES, readUsage, type Feature, type Slip, type Usage } from '../usage';
import { Header, Page, PrimaryButton, Slab } from '../components/ui';

const pct = (v: number) => `${Math.round(v * 100)}\u00a0%`;
const one = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const dayFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });
const times = (n: number) => (n === 1 ? 'einmal' : `${n}-mal`);
const dayName = (key: string) => dayFmt.format(new Date(`${key}T12:00`));

const HEADLINE: Record<Overall, string> = {
  early: 'Noch zu früh.',
  days: 'Mehr Lerntage würden helfen.',
  recall: 'Du vergisst mehr als erwartet.',
  amount: 'Mehr Karten am Tag würden helfen.',
  fine: 'Alles läuft wie geplant.',
};
const ADVICE: Record<Overall, string> = {
  early: 'Nach einer Woche und etwa 30 Wiederholungen lässt sich etwas dazu sagen.',
  days: 'Mit 5 Lerntagen pro Woche ist jeder einzelne kürzer.',
  recall: 'Woran es liegt, steht in jedem Fach unter „Woran hakt es?“.',
  amount: 'In den Einstellungen steht, wie viele empfohlen sind.',
  fine: 'Du behältst so viel wie erwartet und lernst oft genug.',
};

interface Row {
  label: string;
  value: string;
  note?: string;
}

function learningRows(b: LearningBalance, maxCards: number): Row[] {
  const rows: Row[] = [];
  if (b.recall) rows.push({ label: 'Gewusst', value: pct(b.recall.rate), note: `Erwartet waren ${pct(b.recall.expected)} bei ${b.recall.n} Wiederholungen.` });
  if (b.daysPerWeek !== null) rows.push({ label: 'Lerntage pro Woche', value: `${one(b.daysPerWeek)} von 7` });
  if (b.cardsPerDay !== null && b.minutesPerDay !== null)
    rows.push({
      label: 'Pro Lerntag',
      value: `${cardCount(Math.max(1, Math.round(b.cardsPerDay)))}, etwa ${Math.max(1, Math.round(b.minutesPerDay))}\u00a0Min.`,
      note: b.fullDays ? `An ${b.fullDays} von ${b.days} Tagen waren es ${maxCards} oder mehr.` : undefined,
    });
  if (b.msPerCard !== null)
    rows.push({
      label: 'Pro Karte',
      value: `${Math.round(b.msPerCard / 1000)} Sekunden`,
      note: b.breaks.n ? `Das Handy lag ${times(b.breaks.n)} länger als 90 Sekunden offen, zusammen ${Math.round(b.breaks.ms / 60_000)}\u00a0Min.` : undefined,
    });
  if (b.leechShare) rows.push({ label: 'Immer wieder vergessen', value: `${b.leechShare < 0.01 ? 'unter 1\u00a0%' : pct(b.leechShare)} der Karten`, note: b.leechShare > 0.05 ? 'Umformulieren hilft meist mehr als wiederholen.' : undefined });
  return rows;
}

/** Used before anything was counted: what the cards and settings themselves show. */
async function shownByData(): Promise<Feature[]> {
  const [decks, cards, settings] = await Promise.all([db.decks.toArray(), db.cards.toArray(), getSettings()]);
  const out: Array<[Feature, boolean]> = [
    ['exam', decks.some((d) => d.examDate)],
    ['cue', !!settings.studyCue],
    ['gemini', !!settings.geminiApiKey],
    ['backup', !!settings.lastBackupAt || getCloud().at !== undefined],
    ['anki', cards.some((c) => c.ankiKey)],
    ['suspend', cards.some((c) => c.suspended)],
  ];
  return out.flatMap(([f, used]) => (used ? [f] : []));
}

interface Data {
  balance: LearningBalance;
  maxCards: number;
  usage: Usage;
  used: Array<{ key: Feature; n: number }>;
  unused: Feature[];
}

async function load(now: Date): Promise<Data> {
  const [logs, cards, recent, settings, shown] = await Promise.all([logsSince(learningDayStart(addDays(now, -BALANCE_DAYS))), db.cards.toArray(), recentLogs(), getSettings(), shownByData()]);
  const usage = readUsage(now);
  const keys = Object.keys(FEATURES) as Feature[];
  const used = keys.map((key) => ({ key, n: usage.counts[key] ?? 0 })).filter((f) => f.n > 0 || shown.includes(f.key)).sort((a, b) => b.n - a.n);
  return {
    balance: learningBalance(logs, cards, now, cardsPerMinute(recent), await slippingOf(cards), settings.maxCards),
    maxCards: settings.maxCards,
    usage,
    used,
    unused: keys.filter((k) => !used.some((u) => u.key === k)),
  };
}

const slipLine = (s: Slip) => `${dayName(s.day)}, ${PLACES[s.at] ?? s.at}: ${s.text}${s.n > 1 ? ` (${times(s.n)})` : ''}`;

/** Everything a second pair of eyes needs to find a cause (core/report). Never the key, never the text of a card. */
async function report(d: Data): Promise<string> {
  const now = new Date();
  const ctx = await loadDayContext(now);
  const logs = (await logsSince(learningDayStart(addDays(now, -(BALANCE_DAYS - 1))))).filter((l) => l.durationMs !== undefined || l.stability > 0);
  const { settings: s } = ctx;
  const starts = [...d.usage.starts].sort((a, b) => a - b);
  const decks = await Promise.all(
    ctx.decks.map(async (deck) => {
      const own = ctx.cards.filter((c) => c.deckId === deck.id);
      const active = own.filter((c) => !c.suspended);
      const exam = deckExam(deck, now);
      return {
        name: deck.name,
        active: active.length,
        fresh: active.filter((c) => isNew(c.fsrs)).length,
        suspended: own.length - active.length,
        examDays: exam && calendarDaysBetween(now, exam),
        slipping: (await slippingOf(own)).size,
        why: await whyOf(deck.id, now),
      };
    }),
  );
  const count = (key: keyof Usage['counts'], name: string) => `${name}: ${d.usage.counts[key] ? times(d.usage.counts[key]) : 'ja'}${d.usage.last[key] ? `, zuletzt ${dayName(d.usage.last[key])}` : ''}`;
  return reportText({
    about: [
      `Stand ${dayFmt.format(now)}, Fassung ${__APP_VERSION__}, ${__BUILD__}`,
      navigator.userAgent,
      `Bildschirm ${innerWidth} mal ${innerHeight}, ${matchMedia('(display-mode: browser)').matches ? 'im Browser' : 'als App'}`,
      `Höchstens ${s.maxCards} Karten am Tag, ${s.fineGrades ? 'vier' : 'zwei'} Antworten, Gedächtniswerte: ${!s.fsrsWeights ? 'Standard' : s.fsrsSource === 'auto' ? 'angepasst' : 'aus Anki'}`,
      `Gemini ${s.geminiApiKey ? 'eingerichtet' : 'aus'}, Nextcloud ${getCloud().on ? 'verbunden' : 'nicht verbunden'}${getCloud().trouble ? ', letzter Versuch gescheitert' : ''}`,
      ...(starts.length ? [`Start: Mitte ${starts[starts.length >> 1]} ms, längster ${starts.at(-1)} ms`] : []),
    ],
    decks,
    logs,
    answers: judgedAnswers(logs, ctx.cards, now),
    cpm: ctx.cpm,
    used: [
      `Gezählt seit ${dayName(d.usage.since)}`,
      ...(d.usage.counts.goal ? [count('goal', 'Runde')] : []),
      ...(d.usage.counts.early ? [count('early', 'Runde vorzeitig beendet')] : []),
      ...d.used.map((u) => count(u.key, FEATURES[u.key])),
      `Seitdem nicht: ${d.unused.map((k) => FEATURES[k]).join(', ') || 'nichts'}`,
    ],
    slips: d.usage.slips.map(slipLine),
  });
}

/** „Auswertung“: how learning goes, what of Recall is used and what went wrong. All from this phone. */
export function Stats({ route }: { route: Route }) {
  const [data, setData] = useState<Data | null>(null);
  const [short, setShort] = useState<boolean | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  /** Worked out before the tap: a browser only copies right within it. */
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      const d = await load(new Date());
      if (stop.signal.aborted) return;
      setData(d);
      void report(d).then((t) => !stop.signal.aborted && setText(t));
      const a = await amountAdvice(await loadDayContext(), stop.signal);
      if (!stop.signal.aborted) setShort(!!a && a.cards > d.maxCards && a.recall - a.now > 0.015);
    })().catch((e: unknown) => setData(() => { throw e; })); // to SafetyNet, not an empty page
    return () => stop.abort();
  }, []);

  if (!data || short === null) return <Page route={route}>{null}</Page>;
  const { balance, usage, used, unused } = data;
  const verdict = overall(balance, short);
  const rows = learningRows(balance, data.maxCards);

  return (
    <Page
      route={route}
      footer={
        <PrimaryButton className="w-full" disabled={text === null} onClick={() => void copyText(text!).then(setCopied)}>
          {copied ? 'Bericht kopiert' : 'Bericht kopieren'}
        </PrimaryButton>
      }
    >
      <Slab className="pb-6">
        <Header title="Auswertung" back={{ name: 'settings' }} />
        <p className="mt-4 text-sm text-muted">Letzte 4 Wochen, alle Fächer</p>
        <h2 className="headline">{HEADLINE[verdict]}</h2>
        <p className="mt-2">{ADVICE[verdict]}</p>
      </Slab>
      <Rows rows={rows} />

      <h2 className="value mt-10">Was du benutzt</h2>
      <p className="text-sm text-muted">Gezählt seit {dayName(usage.since)}</p>
      <Rows rows={used.map((u) => ({ label: FEATURES[u.key], value: u.n ? times(u.n) : 'ja' }))} />
      {unused.length > 0 && <p className="mt-5 text-sm text-muted">Seitdem nicht: {unused.map((k) => FEATURES[k]).join(', ')}</p>}

      <h2 className="value mt-10">Was schiefging</h2>
      {usage.slips.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Bisher kein Fehler.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {usage.slips.slice(-5).reverse().map((s) => (
            <li key={`${s.day}${s.at}${s.text}`} className="break-words">{slipLine(s)}</li>
          ))}
        </ul>
      )}

      <p role="status" className="mt-10 text-sm text-muted">
        {copied === false ? 'Das Kopieren hat nicht geklappt.' : 'Im Bericht stehen Zahlen und die Namen deiner Fächer, keine Karten.'}
      </p>
    </Page>
  );
}

function Rows({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <dl className="mt-6 space-y-4">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-4">
          <dt>{r.label}</dt>
          <dd className="value text-right">{r.value}</dd>
          {r.note && <dd className="w-full text-sm text-muted">{r.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
