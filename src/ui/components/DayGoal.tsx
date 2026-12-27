import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Tone } from '../../core/tones';
import type { DayGoal as Goal } from '../plan';
import { goalDetail, goalTitle } from '../labels';
import { noteShare, shownShare } from '../shownDay';

/** Below this nothing visible would grow. */
const VISIBLE = 0.01;

/**
 * What is planned today and how much of it is done. The same lines before learning (start page) and
 * after each round, so there is one clear place to stop. `titled`: the minutes
 * already stand in the headline above. `added`: after a round, the part it added grows in the colour of its deck.
 */
export function DayGoal({ goal, titled, added, className = '' }: { goal: Goal; titled?: boolean; added?: { tone: Tone; delay: number }; className?: string }) {
  const share = goal.reached ? 1 : goal.doneMinutes / Math.max(1, goal.doneMinutes + goal.leftMinutes);
  const [seen] = useState(shownShare);
  const from = added ? Math.min(seen ?? share, share) : share;
  const part = useRef<HTMLDivElement>(null);
  useEffect(() => noteShare(share), [share]);
  const delay = added?.delay ?? 0;
  useLayoutEffect(() => {
    if (!part.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = part.current.animate([{ width: 0 }, {}], { duration: 700, delay, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' });
    return () => a.cancel();
  }, [delay]);
  const detail = goalDetail(goal);
  return (
    <div className={className}>
      {!titled && <p className="value mb-2">{goalTitle(goal)}</p>}
      <div className="flex h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className={`h-full bg-ink ${from === share ? 'rounded-r-full transition-[width] duration-200 ease-out' : ''}`} style={{ width: `${from * 100}%` }} />
        {added && share - from >= VISIBLE && (
          <div ref={part} data-tone={added.tone} className="h-full rounded-r-full bg-[var(--tone-swatch)]" style={{ width: `${(share - from) * 100}%` }} />
        )}
      </div>
      {detail && <p className="mt-2 text-sm text-muted short:hidden">{detail}</p>}
    </div>
  );
}
