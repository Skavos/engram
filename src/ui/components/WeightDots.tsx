import type { Weight } from '../../core/types';

export function WeightDots({ weight }: { weight: Weight }) {
  return (
    <span className="mt-2 inline-flex gap-0.5" aria-label={`Gewicht ${weight}×`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`h-1.5 w-1.5 rounded-full ${i <= weight ? 'bg-muted' : 'bg-line'}`} />
      ))}
    </span>
  );
}
