import { useMemo } from 'react';
import { curveFloor, curvePath, type Curve } from '../../core/curves';

const NONE: Curve[] = [];

/**
 * One line per card: how well it is remembered from today to the last day shown. The flatter, the
 * safer. `before` = the same cards before the session, dotted. Decorative for screen readers –
 * the numbers stand next to it as text.
 */
export function Curves({ curves, before = NONE, className = 'h-32' }: { curves: Curve[]; before?: Curve[]; className?: string }) {
  const paths = useMemo(() => {
    const floor = curveFloor([...before, ...curves]);
    return [before.map((c) => curvePath(c, floor)), curves.map((c) => curvePath(c, floor))] as const;
  }, [before, curves]);
  return (
    <svg className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {paths[0].map((d, i) => (
        <path key={`b${i}`} className="before" d={d} />
      ))}
      {paths[1].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** The two ends of the time axis under the curves. */
export function CurveAxis({ end }: { end: string }) {
  return (
    <p className="mt-2 flex justify-between gap-4 text-sm text-muted">
      <span>Heute</span>
      <span className="text-right">{end}</span>
    </p>
  );
}
