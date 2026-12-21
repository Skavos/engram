import type { ReactNode } from 'react';

/** Label, value, detail – every key figure in the app looks like this. */
export function Stat({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <div className="row-span-3 grid min-w-0 grid-rows-subgrid text-sm text-muted">
      <dt className="self-end break-words hyphens-auto">{label}</dt>
      <dd className="value text-ink">{value}</dd>
      {children && <dd>{children}</dd>}
    </div>
  );
}
