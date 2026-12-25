import type { ReactNode, Ref } from 'react';

/**
 * One card lying on the page: tab and top edge in the colour of its deck, the card itself plain so
 * that text and marked terms read as in the sprint. Cards are written and checked on this.
 */
export function IndexCard({
  tabs,
  note,
  fill,
  sheet,
  children,
  className = '',
}: {
  tabs: ReactNode;
  /** Beside the tabs, at the right edge. */
  note?: ReactNode;
  /** The card takes all the height there is (in a flex column). */
  fill?: boolean;
  /** The card below the tab. */
  sheet?: Ref<HTMLDivElement>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`-mx-6 ${fill ? 'flex flex-1 flex-col' : ''} ${className}`}>
      <div className="flex items-end justify-between">
        <div className="no-scrollbar flex min-w-0 overflow-x-auto pl-3">{tabs}</div>
        {note && <p className="pb-2 pl-3 pr-6 text-sm text-muted">{note}</p>}
      </div>
      <div ref={sheet} className={`border-t-[3px] border-t-[var(--tone-swatch)] bg-surface px-6 pb-6 pt-5 ${fill ? 'flex-1' : 'border-b border-b-line'}`}>{children}</div>
    </div>
  );
}

/** The tab that only names the deck. */
export function NameTab({ children }: { children: ReactNode }) {
  return (
    <span className="card-tab min-w-0 !shrink" data-active>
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
