import { useMemo } from 'react';
import { curveFloor, curvePath, type Curve } from '../../core/curves';

/**
 * One line per card: from 100 % when it was last learned to the last day shown. The higher it ends, the
 * safer. Decorative for screen readers – the numbers stand next to it as text. They fan out from one
 * corner: begun at today, in the middle of forgetting, they looked cut off, and each begun at its own day
 * they were a tangle.
 */
export function Curves({ curves, className }: { curves: Curve[]; className: string }) {
  const paths = useMemo(() => {
    const floor = curveFloor(curves);
    return curves.map((c) => curvePath(c, floor));
  }, [curves]);
  return (
    <svg className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="day" d="M100 0V100" />
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** Names the two ends of the curves. */
export function CurveAxis({ end }: { end: string }) {
  return (
    <p className="mt-2 flex justify-between gap-4 text-sm text-muted">
      <span>Zuletzt gelernt</span>
      <span className="text-right">{end}</span>
    </p>
  );
}
