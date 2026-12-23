import { useLayoutEffect, useMemo, useRef } from 'react';
import { curveFloor, curvePath, type Curve } from '../../core/curves';

const NONE: Curve[] = [];
export const RISE_MS = 900;

/**
 * One line per card: from 100 % when it was last learned to the last day shown. The higher it ends, the
 * safer. `before` = the same cards before the session, dotted. Decorative for screen readers –
 * the numbers stand next to it as text. They fan out from one corner: begun at today, in the middle of
 * forgetting, they looked cut off, and each begun at its own day they were a tangle.
 */
export function Curves({
  curves,
  before = NONE,
  rise = false,
  className,
}: {
  curves: Curve[];
  before?: Curve[];
  /** The lines rise from where they were to where they are now – what the session changed. */
  rise?: boolean;
  className: string;
}) {
  const [from, to] = useMemo(() => {
    const floor = curveFloor([...before, ...curves]);
    return [before.map((c) => curvePath(c, floor)), curves.map((c) => curvePath(c, floor))] as const;
  }, [before, curves]);
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (!rise || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lines = [...(ref.current?.querySelectorAll<SVGPathElement>('.now') ?? [])];
    // New cards had no line yet: theirs come up from the bottom. `from` and `to` are both sorted.
    const fresh = Math.max(0, to.length - from.length);
    const bottom = curvePath((curves[0] ?? []).map(() => 0), 0);
    const running = lines.map((el, i) =>
      el.animate([{ d: `path("${from[i - fresh] ?? bottom}")` }, { d: `path("${to[i]}")` }] as Keyframe[], {
        duration: RISE_MS,
        delay: 200 + i * 25,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
      }),
    );
    return () => running.forEach((a) => a.cancel());
  }, [rise, from, to, curves]);

  return (
    <svg ref={ref} className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="day" d="M100 0V100" />
      {from.map((d, i) => (
        <path key={`b${i}`} className="before" d={d} />
      ))}
      {to.map((d, i) => (
        <path key={i} className="now" d={d} />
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
