import type { Weight } from '../../core/types';

/** Weight as a quiet text label (dots looked like the overflow menu). */
export function WeightDots({ weight }: { weight: Weight }) {
  if (weight === 1) return null;
  return (
    <span className="mt-0.5 shrink-0 text-sm text-faint" aria-label={`Gewicht ${weight}×`}>
      {weight}×
    </span>
  );
}
