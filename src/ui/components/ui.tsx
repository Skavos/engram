import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import type { Tone } from '../../core/tones';
import { href, type Route } from '../router';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode };

type SizedProps = BtnProps & { big?: boolean };

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl px-[24px] text-base font-semibold text-balance wrap-anywhere transition-[opacity,background-color,transform] duration-200 ease-out active:scale-[0.98] disabled:cursor-default disabled:opacity-50 disabled:active:scale-100';

/** The one prominent action of a screen. */
const h = (big?: boolean) => (big ? 'min-h-14' : 'min-h-12');

/** The one prominent action of a screen. `big` = answer/decision buttons in the thumb zone. */
export function PrimaryButton({ className = '', big, ...p }: SizedProps) {
  return <button type="button" {...p} className={`${base} ${h(big)} bg-accent text-accent-ink ${className}`} />;
}

/** Equal-ranked alternatives and regular actions. */
export function SecondaryButton({ className = '', big, ...p }: SizedProps) {
  return <button type="button" {...p} className={`${base} ${h(big)} border border-line bg-surface text-ink ${className}`} />;
}

/** „Noch nicht“ and „Gewusst“: two honest answers of equal weight, told apart by colour and place. One word stays on one line, also with a very large system font. */
export function GradeButton({ grade, className = '', ...p }: BtnProps & { grade: 'again' | 'good' }) {
  const look = grade === 'again' ? 'border-again-line bg-again' : 'border-good-line bg-good';
  return <button type="button" {...p} className={`${base} ${h(true)} border !px-[8px] !text-[min(1rem,6.5vw)] text-ink ${look} ${className}`} />;
}

/** Way out / less important alternative. */
export function QuietButton({ className = '', big, ...p }: SizedProps) {
  return <button type="button" {...p} className={`${base} ${h(big)} text-muted ${className}`} />;
}

/** `tone`: the chip stands for a deck and takes its card colour when chosen. */
export function Chip({ className = '', active = false, tone, ...p }: BtnProps & { active?: boolean; tone?: Tone }) {
  return (
    <button
      type="button"
      data-tone={tone}
      aria-pressed={active}
      {...p}
      className={`inline-flex min-h-12 items-center justify-center rounded-xl border px-4 text-sm transition-colors duration-150 ease-out ${
        active ? (tone ? 'border-transparent bg-[var(--tone-swatch)] font-semibold text-[#0d2a30]' : 'border-ink bg-accent-soft text-ink') : 'border-line text-muted'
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

/** Takes the last step of a round back. Top right like the menu: rarely needed, but always in the same place. */
export function UndoButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label="Letzte Antwort zurücknehmen" onClick={onClick} className={`-mr-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted ${className}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 14L4 9l5-5" />
        <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
      </svg>
    </button>
  );
}

/** Settings are rarely needed: top right on „Heute“, out of the thumb zone but in sight. */
export function SettingsLink({ className = '' }: { className?: string }) {
  return (
    <a href={href({ name: 'settings' })} aria-label="Einstellungen" className={`-mr-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted ${className}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-2.9-1.17l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.09 14H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.28-2.91l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </a>
  );
}

export function Header({ title, back, onBack, menu }: { title?: string; back?: Route; /** Instead of opening `back`. */ onBack?: () => void; menu?: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center gap-1 pt-2">
      {back ? (
        <a href={href(back)} onClick={onBack && ((e) => (e.preventDefault(), onBack()))} aria-label="Zurück" className="-ml-3 flex h-12 w-12 items-center justify-center text-muted">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </a>
      ) : null}
      <h1 className="value line-clamp-2 flex-1 !text-[min(1.375rem,7.5vw)]">{title}</h1>
      {menu}
    </header>
  );
}

const icon = (d: ReactNode) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const NAV: Array<{ label: string; route: Route; match: string[]; icon: ReactNode }> = [
  {
    label: 'Heute',
    route: { name: 'home' },
    match: ['home', 'done', 'settings'],
    icon: icon(
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" />
      </>,
    ),
  },
  {
    label: 'Fächer',
    route: { name: 'decks' },
    match: ['decks', 'deck', 'cardNew', 'cardEdit', 'improve', 'check', 'topics'],
    icon: icon(
      <>
        <rect x="4" y="8" width="16" height="12" rx="2.5" />
        <path d="M7 5h10" />
      </>,
    ),
  },
  {
    label: 'Erstellen',
    route: { name: 'create' },
    match: ['create', 'import', 'review', 'anki'],
    icon: icon(<path d="M12 5v14M5 12h14" />),
  },
];

const TYPING_TYPES = new Set(['text', 'search', 'password', 'email', 'url', 'number', 'tel']);

function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && TYPING_TYPES.has(el.type);
}

/**
 * True while a text field has focus – on the phone that means the keyboard is up.
 * Sticky bars then step aside so they never cover what you type.
 */
export function useTyping(): boolean {
  const [typing, setTyping] = useState(() => isTextField(document.activeElement));
  useEffect(() => {
    let timer = 0;
    const onIn = (e: FocusEvent) => {
      if (!isTextField(e.target as Element)) return;
      setTyping(true);
      const el = e.target as HTMLElement;
      // Wait for the keyboard, then bring the field to the middle of what is left.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
    };
    const onOut = () => {
      // Focus may move straight to another field, and a tap on a bar button must not
      // see the bar jump under the finger – settle first.
      window.setTimeout(() => setTyping(isTextField(document.activeElement)), 300);
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);
  return typing;
}

export function Page({
  route,
  children,
  footer,
  nav = true,
  tone,
  fill = false,
}: {
  route: Route;
  children: ReactNode;
  /** Sticky thumb-zone actions above the nav. */
  footer?: ReactNode;
  nav?: boolean;
  /** The deck this screen belongs to. */
  tone?: Tone;
  /** Content reaches down to the bottom bar. */
  fill?: boolean;
}) {
  const typing = useTyping();
  const showNav = nav && !typing;
  return (
    <div className="flex min-h-full flex-col" data-tone={tone}>
      <main className={`mx-auto w-full max-w-measure flex-1 px-6 ${fill ? 'flex flex-col' : 'pb-6'}`}>{children}</main>
      {(footer || showNav) && (
        <div
          className={`${typing ? 'relative' : 'sticky bottom-0'} z-10 border-t border-line/60 bg-paper/95 pb-[var(--edge-nav)] backdrop-blur`}
        >
          {footer && <div className="mx-auto w-full max-w-measure px-6 pt-4 pb-2">{footer}</div>}
          {showNav && (
            <nav className="mx-auto flex w-full max-w-measure px-2 pb-1" aria-label="Hauptnavigation">
              {NAV.map((n) => {
                const active = n.match.includes(route.name);
                return (
                  <a
                    key={n.label}
                    href={href(n.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[64px] min-w-0 flex-1 flex-col items-center justify-center gap-[4px] text-[length:min(0.8125rem,5vw)] transition-colors duration-150 ${
                      active ? 'font-semibold text-ink' : 'text-muted'
                    }`}
                  >
                    <span
                      className={`flex h-[32px] w-[56px] items-center justify-center rounded-xl transition-colors duration-150 ${
                        active ? 'bg-accent-soft' : ''
                      }`}
                    >
                      {n.icon}
                    </span>
                    {/* Large system font: the labels stop growing where three of them still fit side by side. */}
                    <span className="max-w-full text-center leading-tight break-words hyphens-auto">{n.label}</span>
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

/** Coloured top of a screen that belongs to one deck; reaches under the status bar. */
export function Slab({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`on-tone slab -mx-6 px-6 ${className}`}
      style={{ marginTop: 'calc(-1 * env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}
    >
      {children}
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 text-muted transition-transform duration-200 ease-out ${open ? 'rotate-90' : ''}`}
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/**
 * Everything that opens more content in place looks the same: muted text + chevron.
 */
export function Disclosure({
  open,
  onToggle,
  children,
  className = '',
}: {
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={`-ml-1 inline-flex min-h-12 items-center gap-1 px-1 text-left text-sm font-semibold text-muted transition-colors duration-150 hover:text-ink ${className}`}
    >
      <Chevron open={open} />
      {children}
    </button>
  );
}

/**
 * One line of a register: name left, what is set right now right. The value explains the row, so
 * it needs no sentence; tapping opens just the control.
 */
export function Row({
  name,
  value,
  small,
  stacked,
  open,
  onToggle,
  children,
}: {
  name: string;
  value?: string;
  /** Where the rows only accompany something bigger, e.g. the card above them. */
  small?: boolean;
  /** Value below the name in every row: for names of any length, so that no single row wraps. */
  stacked?: boolean;
  /** Left out: tapping leads on to another screen instead of opening something here. */
  open?: boolean;
  onToggle: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-line">
      <h2>
        <button type="button" aria-expanded={open} onClick={onToggle} className={`flex w-full items-center gap-3 text-left ${small ? 'min-h-14 py-2' : 'min-h-16 py-3'}`}>
          <span className={`flex min-w-0 flex-1 ${stacked ? 'flex-col' : 'flex-wrap items-baseline justify-between gap-x-3'}`}>
            <span className={small ? '' : 'value min-w-0'}>{name}</span>
            <span className={`text-sm text-muted ${small ? 'min-w-0 max-w-full truncate' : ''}`}>{value}</span>
          </span>
          <Chevron open={!!open} />
        </button>
      </h2>
      {open && <div className="fade-in pb-6">{children}</div>}
    </section>
  );
}

/** Switches between views of the same thing (not a value of the item – that is a Chip). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className = '',
}: {
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={`flex flex-wrap rounded-2xl bg-sunk p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`min-h-11 min-w-fit flex-1 rounded-xl px-3 text-sm transition-colors duration-150 ease-out disabled:opacity-40 ${
              active ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-muted'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Creates something new – dashed, so it never reads as a selectable option. */
export function AddButton({ className = '', children, ...p }: BtnProps) {
  return (
    <button
      type="button"
      {...p}
      className={`inline-flex min-h-12 items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong px-4 text-sm text-muted transition-colors duration-150 hover:text-ink ${className}`}
    >
      <span aria-hidden="true">+</span>
      {children}
    </button>
  );
}

/** One quiet line; `action` is a link or button with `noticeAction`, a full thumb high. */
export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  if (!action) return <div className="rounded-2xl bg-sunk px-4 py-3 text-sm text-muted">{children}</div>;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-sunk px-4 text-sm text-muted">
      <p className="min-w-0 flex-[1_1_12rem] py-3">{children}</p>
      {action}
    </div>
  );
}

export const noticeAction = 'inline-flex min-h-12 min-w-12 items-center text-sm text-ink underline underline-offset-4';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

/** You write on a line, as on a card – no boxes. */
export const inputClass =
  'w-full rounded-none border-0 border-b-2 border-line-strong bg-transparent px-0 py-2 min-h-12 text-base text-ink placeholder:text-faint focus:border-ink focus:outline-none';

/** A text field that grows with its content – long answers are never cut off. */
export function TextArea({ className = '', value, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`; // + borders
  }, [value]);
  return <textarea ref={ref} value={value} {...p} className={`${inputClass} resize-none overflow-hidden ${className}`} />;
}
