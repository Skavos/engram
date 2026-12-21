import { useEffect, useState } from 'react';
import { NOTHING_LEFT_TEXT } from '../../core/queue';
import { WEEK_TARGET_DAYS } from '../../core/stats';
import { extraQueue, loadDayContext, nextGoalBlock, tomorrowPreview, weekNow, type PlanOption } from '../plan';
import { navigate } from '../router';
import { getLastSummary } from '../sessionStore';
import { WeekDots } from '../components/WeekDots';
import { PrimaryButton, QuietButton } from '../components/ui';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)} %`);

export function Done() {
  const summary = getLastSummary();
  const [tomorrow, setTomorrow] = useState<{ cards: number; minutes: number } | null>(null);
  const [week, setWeek] = useState<{ days: boolean[]; count: number } | null>(null);
  const [nothingLeft, setNothingLeft] = useState(false);
  const [nextBlock, setNextBlock] = useState<PlanOption | null | undefined>(undefined);

  useEffect(() => {
    void tomorrowPreview().then(setTomorrow);
    void weekNow().then(setWeek);
    if (summary) void nextGoalBlock(summary.deckId).then(setNextBlock);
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
      <div className="flex-1 pt-16">
        <p className="text-sm text-faint">{summary.deckName}</p>
        <h1 className="mt-1 font-read text-3xl">{nextBlock ? 'Block geschafft.' : 'Gut gemacht.'}</h1>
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
                <WeekDots days={week.days} />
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
      </div>

      <div className="sticky bottom-0 bg-paper pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
        {nextBlock === undefined ? null : nextBlock ? (
          <>
            <p className="mb-3 text-center text-sm text-muted">Kurz durchatmen – dann weiter, wenn du magst.</p>
            <PrimaryButton
              className="w-full"
              onClick={() => navigate({ name: 'sprint', deckId: nextBlock.deck.id, kind: 'goal' }, { replace: true })}
            >
              {nextBlock.deck.id === summary.deckId
                ? `Weiter (≈ ${nextBlock.minutes} Min.)`
                : `Weiter mit ${nextBlock.deck.name} (≈ ${nextBlock.minutes} Min.)`}
            </PrimaryButton>
            <QuietButton className="mt-1 w-full" onClick={() => navigate({ name: 'home' }, { replace: true })}>
              Später weiter
            </QuietButton>
          </>
        ) : (
          <FinalButtons nothingLeft={nothingLeft} onMore={() => void moreCards()} />
        )}
      </div>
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
