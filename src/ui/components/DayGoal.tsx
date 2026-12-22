import type { DayGoal as Goal } from '../plan';
import { goalDetail, goalTitle } from '../labels';

/**
 * What is recommended today, how much of it is done, and where „extra“ begins. The same lines before
 * learning (start page) and after each round, so there is one clear place to stop.
 */
export function DayGoal({ goal, className = '' }: { goal: Goal; className?: string }) {
  const share = goal.reached ? 1 : goal.doneMinutes / Math.max(1, goal.doneMinutes + goal.leftMinutes);
  return (
    <div className={className}>
      <p className="value">{goalTitle(goal)}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted short:hidden">{goalDetail(goal)}</p>
    </div>
  );
}
