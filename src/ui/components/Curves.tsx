import { useLayoutEffect, useMemo, useRef } from 'react';
import { curvePath, type Curve } from '../../core/curves';

const NONE: Curve[] = [];
export const RISE_MS = 900;

/** Where a line ends: a dot, drawn as a stroke of no length so that it stays round. */
const endDot = (c: Curve) => `M100 ${((1 - c.at(-1)!) * 100).toFixed(2)}h0`;

/**
 * One line per card: how well it is remembered from today to the last day shown. The higher, the
 * safer. `before` = the same cards before the session, dotted. Decorative for screen readers –
 * the numbers stand next to it as text. They run from one upright to the other, each above its word
 * on the axis, and end in a dot: lines that just stop look cut off.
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
  const [from, to] = useMemo(() => [before.map(curvePath), curves.map(curvePath)] as const, [before, curves]);
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (!rise || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lines = [...(ref.current?.querySelectorAll<SVGPathElement>('.now') ?? [])];
    // New cards had no line yet: theirs come up from the bottom. `from` and `to` are both sorted.
    const fresh = Math.max(0, to.length - from.length);
    const flat = curves[0]?.map(() => 0) ?? [];
    const dots = [...(ref.current?.querySelectorAll<SVGPathElement>('.end') ?? [])];
    const rising = (el: SVGPathElement, i: number, a: string, b: string) =>
      el.animate([{ d: `path("${a}")` }, { d: `path("${b}")` }] as Keyframe[], {
        duration: RISE_MS,
        delay: 200 + i * 25,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
      });
    const running = [
      ...lines.map((el, i) => rising(el, i, from[i - fresh] ?? curvePath(flat), to[i]!)),
      ...dots.map((el, i) => rising(el, i, endDot(before[i - fresh] ?? flat), endDot(curves[i]!))),
    ];
    return () => running.forEach((a) => a.cancel());
  }, [rise, from, to, before, curves]);

  return (
    <svg ref={ref} className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="day" d="M0 0V100M100 0V100" />
      {from.map((d, i) => (
        <path key={`b${i}`} className="before" d={d} />
      ))}
      {to.map((d, i) => (
        <path key={i} className="now" d={d} />
      ))}
      {curves.map((c, i) => (
        <path key={`e${i}`} className="end" d={endDot(c)} />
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
