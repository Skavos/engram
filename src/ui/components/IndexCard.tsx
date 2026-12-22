import type { ReactNode } from 'react';

/**
 * One card lying on the page: tab and top edge in the colour of its deck, the card itself plain so
 * that text and marked terms read as in the sprint. Cards are written and checked on this.
 */
export function IndexCard({ tabs, children, className = '' }: { tabs: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`-mx-6 ${className}`}>
      <div className="no-scrollbar flex overflow-x-auto pl-3">{tabs}</div>
      <div className="border-b border-t-[3px] border-b-line border-t-[var(--tone-swatch)] bg-surface px-6 pb-6 pt-4">{children}</div>
    </div>
  );
}

/** The tab that only names the deck. */
export function NameTab({ children }: { children: ReactNode }) {
  return (
    <span className="card-tab" data-active>
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Tabs to choose from; the one in front has the colour. */
export function ChoiceTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          data-active={o.value === value || undefined}
          className="card-tab"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
