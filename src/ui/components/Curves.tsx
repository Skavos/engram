import { useLayoutEffect, useMemo, useRef } from 'react';
import { curvePath, todayAt, type Curve } from '../../core/curves';

const NONE: Curve[] = [];
export const RISE_MS = 900;

/** Where a line begins: when the card was last learned. */
const startDot = (path: string) => `${path.slice(0, path.indexOf('L'))}h0`;
/** Where a line ends: a dot, drawn as a stroke of no length so that it stays round. */
const endDot = (c: Curve) => `M100 ${((1 - c.recall.at(-1)!) * 100).toFixed(2)}h0`;

/**
 * One line per card: from 100 % when it was last learned, across today, to the last day shown. The
 * higher, the safer. `before` = the same cards before the session, dotted. Decorative for screen readers –
 * the numbers stand next to it as text. Every line shows where it comes from and ends in a dot on the
 * upright above its word: lines that begin at today or just stop look cut off.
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
  const [from, to, today] = useMemo(() => {
    const all = [...before, ...curves];
    return [before.map((c) => curvePath(c, all)), curves.map((c) => curvePath(c, all)), todayAt(all) * 100] as const;
  }, [before, curves]);
  const ref = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    if (!rise || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lines = [...(ref.current?.querySelectorAll<SVGPathElement>('.now') ?? [])];
    // New cards had no line yet: theirs come up from the bottom. `from` and `to` are both sorted.
    const fresh = Math.max(0, to.length - from.length);
    const flat = (c: Curve): Curve => ({ ...c, recall: c.recall.map(() => 0) });
    const all = [...before, ...curves];
    const dots = [...(ref.current?.querySelectorAll<SVGPathElement>('.end') ?? [])];
    const rising = (el: SVGPathElement, i: number, a: string, b: string) =>
      el.animate([{ d: `path("${a}")` }, { d: `path("${b}")` }] as Keyframe[], {
        duration: RISE_MS,
        delay: 200 + i * 25,
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
      });
    const running = [
      ...lines.map((el, i) => rising(el, i, from[i - fresh] ?? curvePath(flat(curves[i]!), all), to[i]!)),
      ...dots.map((el, i) => rising(el, i, endDot(before[i - fresh] ?? flat(curves[i]!)), endDot(curves[i]!))),
    ];
    return () => running.forEach((a) => a.cancel());
  }, [rise, from, to, before, curves]);

  return (
    <svg ref={ref} className={`curves ${className}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className="day" d={`M0 0H100M${today} 0V100M100 0V100`} />
      {from.map((d, i) => (
        <path key={`b${i}`} className="before" d={d} />
      ))}
      {to.map((d, i) => (
        <path key={i} className="now" d={d} />
      ))}
      {to.map((d, i) => (
        <path key={`s${i}`} className="dot" d={startDot(d)} />
      ))}
      {curves.map((c, i) => (
        <path key={`e${i}`} className="dot end" d={endDot(c)} />
      ))}
    </svg>
  );
}

/** Names the two uprights: today and the last day shown. `curves`: all that share the picture. */
export function CurveAxis({ curves, end }: { curves: readonly Curve[]; end: string }) {
  return (
    <p className="mt-2 flex justify-between gap-4 text-sm text-muted" style={{ paddingLeft: `${todayAt(curves) * 100}%` }}>
      <span>Heute</span>
      <span className="text-right">{end}</span>
    </p>
  );
}
