import { useLayoutEffect, useMemo, useRef } from 'react';
import { curveFloor, curvePath, type Curve } from '../../core/curves';

export const RISE_MS = 900;

/**
 * One line per card: from 100 % when it was last learned to the last day shown. The higher it ends, the
 * safer. Decorative for screen readers – the numbers stand next to it as text. They fan out from one
 * corner: begun at today, in the middle of forgetting, they looked cut off, and each begun at its own day
 * they were a tangle.
 */
export function Curves({
  curves,
  from,
  className,
}: {
  curves: Curve[];
  /**
   * The same cards in the same order before learning: each line rises from where it was to where it is now.
   * Null where there was nothing to know (core/curves), that line comes up from the bottom.
   */
  from?: Array<Curve | null>;
  className: string;
}) {
  const [start, to] = useMemo(() => {
    const floor = curveFloor([...(from ?? []).filter((c) => !!c), ...curves]);
    return [from?.map((c) => (c ? curvePath(c, floor) : null)), curves.map((c) => curvePath(c, floor))] as const;
  }, [from, curves]);
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (!start || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lines = [...(ref.current?.querySelectorAll<SVGPathElement>('.now') ?? [])];
    const bottom = curvePath((curves[0] ?? []).map(() => 0), 0);
    const running = lines.map((el, i) =>
      el.animate([{ d: `path("${start[i] ?? bottom}")` }, { d: `path("${to[i]}")` }] as Keyframe[], {
        duration: RISE_MS,
        delay: 200 + i * 25,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
      }),
    );
    return () => running.forEach((a) => a.cancel());
  }, [start, to, curves]);

  return (
    <svg ref={ref} className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="day" d="M100 0V100" />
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
