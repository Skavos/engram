import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { isLeech } from '../../core/leech';
import { db } from '../../db/db';
import { plainPreview } from '../markdown';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { WEEK_TARGET_DAYS, type WeekRhythm } from '../../core/stats';
import { extraQueue, loadDayContext, nextGoalBlock, tomorrowPreview, weekNow, type PlanOption } from '../plan';
import { navigate } from '../router';
import { getLastSummary } from '../sessionStore';
import { WeekDots } from '../components/WeekDots';
import { Disclosure, Link, PrimaryButton, QuietButton } from '../components/ui';
import { CuePicker } from '../components/CuePicker';
import { planLine, shouldAskForCue } from '../../core/habit';
import { getSettings, updateSettings } from '../../db/repo';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)} %`);

export function Done() {
  const summary = getLastSummary();
  const [tomorrow, setTomorrow] = useState<{ cards: number; minutes: number } | null>(null);
  const [week, setWeek] = useState<WeekRhythm | null>(null);
  const [nothingLeft, setNothingLeft] = useState(false);
  const [nextBlock, setNextBlock] = useState<PlanOption | null | undefined>(undefined);
  const draftsLeft = useLiveQuery(() => db.drafts.count()) ?? 0;

  useEffect(() => {
    void tomorrowPreview().then(setTomorrow);
    void weekNow().then(setWeek);
    if (summary?.kind === 'fresh') setNextBlock(null);
    else if (summary) void nextGoalBlock(summary.deckId).then(setNextBlock);
  }, [summary]);

  useEffect(() => {
    if (!summary) navigate({ name: 'home' }, { replace: true });
  }, [summary]);
  if (!summary) return null;

  const moreCards = async () => {
    const ctx = await loadDayContext();
    const own = ctx.decks.find((d) => d.id === summary.deckId);
    const deck =
      (own && extraQueue(ctx, own).length > 0 ? own : undefined) ??
      ctx.decks.find((d) => extraQueue(ctx, d).length > 0);
    if (deck) navigate({ name: 'sprint', deckId: deck.id, kind: 'extra' }, { replace: true });
    else setNothingLeft(true);
  };

  return (
    <div className="mx-auto flex min-h-full max-w-measure flex-col px-6">
      <main className="flex-1 pt-16">
        <p className="text-sm text-faint break-words">{summary.deckName}</p>
        {/* Milkman et al. 2021: rewarding the return after a break worked best of 54 nudges. */}
        <h1 className="mt-1 font-read text-3xl">
          {summary.returned ? 'Schön, dass du wieder da bist.' : nextBlock ? 'Block geschafft.' : 'Gut gemacht.'}
        </h1>
        <p className="mt-2 text-muted">
          {summary.answered} {summary.answered === 1 ? 'Karte' : 'Karten'} in etwa {summary.minutes} Min.
        </p>

        <dl className="mt-10 space-y-6">
          {summary.after !== null && (
            <div>
              <dt className="text-sm text-faint">{summary.metricLabel}</dt>
              <dd className="mt-1 font-read text-2xl">
                {summary.before !== null && (
                  <>
                    {pct(summary.before)} <span className="text-faint">→</span>{' '}
                  </>
                )}
                {pct(summary.after)}
              </dd>
            </div>
          )}
          {week && (
            <div>
              <dt className="text-sm text-faint">Wochenrhythmus</dt>
              <dd className="mt-1 flex items-center gap-3">
                <span className="text-lg">
                  {week.count} von {WEEK_TARGET_DAYS} Tagen
                </span>
                <WeekDots days={week.days} future={week.future} />
              </dd>
            </div>
          )}
          {tomorrow && !nextBlock && (
            <div>
              <dt className="text-sm text-faint">Morgen</dt>
              <dd className="mt-1 text-lg">
                {tomorrow.cards === 0
                  ? 'Nichts Dringendes – Zeit für Neues.'
                  : `etwa ${tomorrow.cards} ${tomorrow.cards === 1 ? 'Karte' : 'Karten'}, ≈ ${tomorrow.minutes} Min.`}
              </dd>
            </div>
          )}
        </dl>
        <AskCue />
        <Slipping ids={summary.leechIds} />
      </main>

      <footer className="sticky bottom-0 bg-paper pb-[var(--edge-bottom)] pt-4">
        {nextBlock === undefined ? null : nextBlock ? (
          <>
            <p className="mb-3 text-center text-sm text-muted">Kurz durchatmen – dann weiter, wenn du magst.</p>
            <PrimaryButton
              className="w-full"
              onClick={() => navigate({ name: 'sprint', deckId: nextBlock.deck.id, kind: 'goal' }, { replace: true })}
            >
              {nextBlock.deck.id === summary.deckId
                ? `Weiter (${nextBlock.minutes} Min.)`
                : `Weiter mit ${nextBlock.deck.name} (${nextBlock.minutes} Min.)`}
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
              Später weiter
            </QuietButton>
          </>
        ) : (
          summary.kind === 'fresh' && draftsLeft > 0 ? (
            <>
              <PrimaryButton className="w-full" onClick={() => navigate({ name: 'review' }, { replace: true })}>
                Weiter prüfen ({draftsLeft})
              </PrimaryButton>
              <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
                Später
              </QuietButton>
            </>
          ) : (
            <FinalButtons nothingLeft={nothingLeft} onMore={() => void moreCards()} />
          )
        )}
      </footer>
    </div>
  );
}

function FinalButtons({ nothingLeft, onMore }: { nothingLeft: boolean; onMore: () => void }) {
  return (
    <>
        {nothingLeft && <p className="mb-3 text-center text-sm text-muted">{NOTHING_LEFT_TEXT}</p>}
        <PrimaryButton className="w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
          Fertig für heute
        </PrimaryButton>
        {nothingLeft ? (
          <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'import' })}>
            Karten importieren
          </QuietButton>
        ) : (
          <QuietButton className="mt-1 w-full" onClick={onMore}>
            Noch 10 Karten
          </QuietButton>
        )}
    </>
  );
}

/**
 * Cards missed in this session that keep slipping: one quiet line, the list on tap.
 * Live – a card edited (or kept with „Passt so“) in the meantime drops out.
 */
function Slipping({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  const cards = useLiveQuery(async () => (await db.cards.bulkGet(ids)).filter((c) => !!c && isLeech(c)), [ids.join()]);
  if (!cards || cards.length === 0) return null;
  return (
    <div className="mt-8">
      <Disclosure open={open} onToggle={() => setOpen((o) => !o)}>
        {cards.length === 1 ? '1 Karte hakt immer wieder' : `${cards.length} Karten haken immer wieder`}
      </Disclosure>
      {open && (
        <div className="fade-in">
          <p className="mt-2 text-sm text-faint">Umformulieren hilft meist mehr als wiederholen.</p>
          <ul className="mt-2 divide-y divide-line">
            {cards.map((c) => (
              <li key={c!.id}>
                <Link to={{ name: 'cardEdit', id: c!.id }} className="flex min-h-12 items-center py-3">
                  {plainPreview(c!.front, 90)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Wenn-dann-Plan, offered once – right after a session, when learning just felt good.
 * Shown once, then only in the settings.
 */
function AskCue() {
  const [state, setState] = useState<'hidden' | 'ask' | string>('hidden');
  useEffect(() => {
    let alive = true;
    void getSettings().then((s) => {
      if (!alive || !shouldAskForCue(s)) return;
      setState('ask');
      void updateSettings({ studyCueAsked: true });
    });
    return () => {
      alive = false;
    };
  }, []);
  if (state === 'hidden') return null;
  return (
    <section className="fade-in mt-10" aria-labelledby="cue-title">
      <h2 id="cue-title" className="text-sm text-faint">
        Wann passt dein Sprint am besten?
      </h2>
      {state === 'ask' ? (
        <div className="mt-3">
          <CuePicker
            onPick={(cue) => {
              if (!cue) return;
              void updateSettings({ studyCue: cue });
              setState(cue);
            }}
          />
          <p className="mt-2 text-xs text-faint">Ein fester Moment macht Lernen zur Gewohnheit.</p>
        </div>
      ) : (
        <p className="fade-in mt-1 text-lg">{planLine(state)} ✓</p>
      )}
    </section>
  );
}
