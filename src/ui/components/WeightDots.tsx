import type { Weight } from '../../core/types';
import { WEIGHT_LABEL } from '../labels';

/** Weight as a quiet word in lists; „Normal“ is not shown. */
export function WeightDots({ weight }: { weight: Weight }) {
  if (weight === 1) return null;
  return <span className="mt-0.5 shrink-0 text-sm text-muted">{WEIGHT_LABEL[weight].toLowerCase()}</span>;
}
