import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { href, type Route } from '../router';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode };

const base =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-base font-medium transition-[opacity,background-color,transform] duration-200 ease-out active:scale-[0.98] disabled:active:scale-100';

/** The one prominent action of a screen. */
export function PrimaryButton({ className = '', ...p }: BtnProps) {
  return <button type="button" {...p} className={`${base} bg-accent text-accent-ink ${className}`} />;
}

export function SecondaryButton({ className = '', ...p }: BtnProps) {
  return <button type="button" {...p} className={`${base} border border-line bg-surface text-ink ${className}`} />;
}

export function QuietButton({ className = '', ...p }: BtnProps) {
  return <button type="button" {...p} className={`${base} text-muted ${className}`} />;
}

export function Chip({ className = '', active = false, ...p }: BtnProps & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...p}
      className={`inline-flex min-h-12 items-center justify-center rounded-full border px-4 text-sm transition-colors duration-150 ease-out ${
        active ? 'border-accent bg-accent-soft text-ink' : 'border-line text-muted'
      } ${className}`}
    />
  );
}

export function Link({ to, className = '', children }: { to: Route; className?: string; children: ReactNode }) {
  return (
    <a href={href(to)} className={className}>
      {children}
    </a>
  );
}

/** Rare actions live top-right (§5 Daumenzone). */
export function Menu({ items }: { items: Array<{ label: string; onSelect: () => void }> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Weitere Aktionen"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-12 w-12 items-center justify-center rounded-full text-muted"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="10" r="1.75" />
          <circle cx="10" cy="10" r="1.75" />
          <circle cx="16" cy="10" r="1.75" />
        </svg>
      </button>
      {open && (
        <div className="fade-in absolute right-0 top-12 z-20 min-w-48 overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-lg">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              className="block min-h-12 w-full px-4 text-left text-ink hover:bg-sunk"
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Header({ title, back, menu }: { title?: string; back?: Route; menu?: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center gap-1 pt-2">
      {back ? (
        <a href={href(back)} aria-label="Zurück" className="-ml-3 flex h-12 w-12 items-center justify-center text-muted">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </a>
      ) : null}
      <h1 className="flex-1 truncate text-lg font-medium">{title}</h1>
      {menu}
    </header>
  );
}

const NAV: Array<{ label: string; route: Route; match: string[] }> = [
  { label: 'Heute', route: { name: 'home' }, match: ['home', 'done'] },
  { label: 'Fächer', route: { name: 'decks' }, match: ['decks', 'deck', 'cardNew', 'cardEdit'] },
  { label: 'Import', route: { name: 'import' }, match: ['import', 'review'] },
  { label: 'Einstellungen', route: { name: 'settings' }, match: ['settings'] },
];

export function Page({
  route,
  children,
  footer,
  nav = true,
}: {
  route: Route;
  children: ReactNode;
  /** Sticky thumb-zone actions above the nav. */
  footer?: ReactNode;
  nav?: boolean;
}) {
  return (
    <div className="flex min-h-full flex-col">
      <main className="mx-auto w-full max-w-measure flex-1 px-6 pb-6">{children}</main>
      {(footer || nav) && (
        <div className="sticky bottom-0 z-10 border-t border-line/60 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
          {footer && <div className="mx-auto w-full max-w-measure px-6 pt-4 pb-2">{footer}</div>}
          {nav && (
            <nav className="mx-auto flex w-full max-w-measure justify-around px-2" aria-label="Hauptnavigation">
              {NAV.map((n) => {
                const active = n.match.includes(route.name);
                return (
                  <a
                    key={n.label}
                    href={href(n.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-12 flex-1 items-center justify-center text-sm transition-colors duration-150 ${
                      active ? 'font-medium text-ink' : 'text-faint'
                    }`}
                  >
                    {n.label}
                  </a>
                );
              })}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl bg-sunk px-4 py-3 text-sm text-muted">{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none';
