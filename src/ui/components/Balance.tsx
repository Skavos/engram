import { useEffect, useState } from 'react';
import { cardsPerMinute } from '../../core/goal';
import { BALANCE_DAYS, learningBalance, type LearningBalance } from '../../core/metrics';
import { addDays, learningDayStart } from '../../core/time';
import { WEEK_TARGET_DAYS } from '../../core/stats';
import { db } from '../../db/db';
import { logsSince, recentDurations, slippingOf } from '../../db/repo';

const pct = (v: number) => `${Math.round(v * 100)} %`;
const one = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });

const RECALL_NOTE = {
  ok: 'Die Abstände sitzen.',
  low: 'Das gleicht sich mit der Zeit aus.',
  high: 'Karten könnten seltener kommen, das gleicht sich aus.',
} as const;

/**
 * „Lernbilanz“ (UX-Leitfaden §7): honest numbers from the own reviews, second level only.
 * Plain values with one quiet line each – no score, no ranking.
 */
export function Balance({ dailyMinutes }: { dailyMinutes: number }) {
  const [b, setB] = useState<LearningBalance | null>(null);
  useEffect(() => {
    const now = new Date();
    void Promise.all([
      logsSince(learningDayStart(addDays(now, -BALANCE_DAYS))),
      db.cards.toArray(),
      recentDurations(),
    ]).then(async ([logs, cards, durations]) => setB(learningBalance(logs, cards, now, cardsPerMinute(durations), await slippingOf(cards))));
  }, []);
  if (!b) return null;
  const rows: Array<{ label: string; value: string; note?: string }> = [];
  if (b.recall) {
    rows.push({
      label: 'Tatsächlich gewusst',
      value: pct(b.recall.rate),
      note: `Erwartet ${pct(b.recall.expected)}. ${RECALL_NOTE[b.recall.verdict]}`,
    });
  }
  if (b.daysPerWeek !== null) {
    rows.push({
      label: 'Lerntage pro Woche',
      value: `${one(b.daysPerWeek)} von 7`,
      note: b.daysPerWeek >= WEEK_TARGET_DAYS ? 'Im Rhythmus.' : undefined,
    });
  }
  if (b.minutesPerDay !== null) {
    rows.push({ label: 'Pro Lerntag', value: `etwa ${Math.max(1, Math.round(b.minutesPerDay))} Min.`, note: `Ziel ${dailyMinutes} Min.` });
  }
  if (b.leechShare !== null && b.leechShare > 0) {
    rows.push({
      label: 'Karten, die haken',
      value: b.leechShare < 0.01 ? 'unter 1 %' : pct(b.leechShare),
      note: b.leechShare > 0.05 ? 'Umformulieren hilft meist mehr als wiederholen.' : undefined,
    });
  }
  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Erscheint, sobald du eine Woche gelernt hast.</p>
      ) : (
        <dl className="space-y-4">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-4">
              <dt>{r.label}</dt>
              <dd className="value text-right">{r.value}</dd>
              {r.note && <dd className="w-full text-sm text-muted">{r.note}</dd>}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
