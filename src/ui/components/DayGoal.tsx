import type { DayGoal as Goal } from '../plan';
import { goalDetail, goalTitle } from '../labels';

/**
 * What is recommended today, how much of it is done, and where „extra“ begins. The same lines before
 * learning (start page) and after each round, so there is one clear place to stop. `titled`: the minutes
 * already stand in the headline above.
 */
export function DayGoal({ goal, titled, className = '' }: { goal: Goal; titled?: boolean; className?: string }) {
  const share = goal.reached ? 1 : goal.doneMinutes / Math.max(1, goal.doneMinutes + goal.leftMinutes);
  return (
    <div className={className}>
      {!titled && <p className="value mb-2">{goalTitle(goal)}</p>}
      <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-ink transition-[width] duration-200 ease-out" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted short:hidden">{goalDetail(goal)}</p>
    </div>
  );
}
