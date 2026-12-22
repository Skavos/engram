import { useEffect, useRef, useState } from 'react';
import type { ParseResult } from '../../db/importSchema';
import { Disclosure, inputClass, Notice, PrimaryButton, QuietButton } from './ui';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const done = document.execCommand('copy');
    ta.remove();
    return done;
  }
}

/**
 * Where the exchange with the chat stands. Android may drop the app while you are over there, so
 * it is remembered (for a day): that the prompt is out, and the part of an answer that broke off.
 * Each deck has its own: a prompt copied for one says nothing about another.
 */
const KEY = 'engram.chat:';
interface Exchange<T> {
  /** The screen (and deck) it belongs to. */
  place: string;
  at: number;
  cards: T[];
}
function readExchange<T>(place: string): Exchange<T> | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY + place) ?? 'null') as Exchange<T> | null;
    if (x && Date.now() - x.at < 24 * 3600_000) return x;
    localStorage.removeItem(KEY + place);
    return null;
  } catch {
    return null;
  }
}
function writeExchange(place: string, x: Exchange<unknown> | null) {
  try {
    if (x) localStorage.setItem(KEY + place, JSON.stringify(x));
    else localStorage.removeItem(KEY + place);
  } catch {
    /* private mode: kept in memory only */
  }
}

/** Exchanges under way on screens of this kind, the latest first. `held`: cards of an answer that broke off. */
export function openChats(prefix: string): Array<{ place: string; held: number }> {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY + prefix))
      .flatMap((k) => readExchange(k.slice(KEY.length)) ?? [])
      .sort((a, b) => b.at - a.at)
      .map((x) => ({ place: x.place, held: x.cards.length }));
  } catch {
    return [];
  }
}

/** The next screen for this place goes on where its exchange stands. */
let resuming: string | null = null;
export function resumeChat(place: string): void {
  resuming = place;
}
/** Until the first change of screen: the app was just (re)started, perhaps by Android in the middle of an exchange. */
let restarted = true;
window.addEventListener('hashchange', () => (restarted = false));

/**
 * Who opens the screen anew starts anew: an old „Kopiert“ would hide that the clipboard holds something
 * else by now. Only the cards of an answer that broke off are never dropped.
 */
function initial<T>(place: string): Exchange<T> | null {
  const x = readExchange<T>(place);
  return x && (restarted || resuming === place || x.cards.length > 0) ? x : null;
}

/** Whether the screen for this place opens in the middle of its exchange. */
export const goesOn = (place: string) => initial(place) !== null;

/** Continued answers sometimes repeat the last entry. */
function join<T>(a: T[], b: T[]): T[] {
  const key = (x: T) => {
    const { front, back } = x as { front?: string; back?: string };
    return front === undefined ? JSON.stringify(x) : `${front}\n${back}`;
  };
  const seen = new Set(a.map(key));
  return [...a, ...b.filter((x) => !seen.has(key(x)))];
}

/**
 * Prompt out, answer back. One next step at a time: first the prompt is the main button, once it
 * is copied the answer is. The answer is usually on the clipboard already – one tap instead of
 * long-press and paste; the text field is only the fallback.
 */
export function useChat<T>({
  place,
  prompt,
  parse,
  hint,
  attach,
  onCards,
  onProblem,
  onLeave,
}: {
  place: string;
  prompt: string;
  parse: (raw: string) => ParseResult<T>;
  /** What to do with the prompt. */
  hint: string;
  /** The same once it is copied. */
  attach: string;
  onCards: (cards: T[]) => Promise<void>;
  onProblem: (errors: string[]) => void;
  /** Out of a started exchange. */
  onLeave: () => void;
}) {
  const [now, setNowState] = useState(() => initial<T>(place));
  useEffect(() => void (resuming = null), []);
  const [copies, setCopies] = useState(0);
  const [show, setShow] = useState(false);
  const [manual, setManual] = useState(false);
  const [raw, setRaw] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const setNow = (x: Exchange<T> | null) => {
    setNowState(x);
    writeExchange(place, x);
  };
  const held = now?.cards ?? [];

  const copy = async () => {
    if (!(await copyText(prompt))) return onProblem(['Kopieren hat nicht geklappt. Bitte nochmal tippen.']);
    onProblem([]);
    setCopies((n) => n + 1);
    setShow(false);
    setManual(false);
    setRaw('');
    setNow({ place, at: Date.now(), cards: [] }); // a new prompt starts a new answer
  };
  const submit = async (text: string) => {
    // Also with own hints typed behind it: the example in it would pass for a card.
    if (text.includes(prompt.slice(0, 80))) return onProblem(['Das ist noch der Prompt. Kopier im Chat die Antwort.']);
    const r = parse(text);
    if (!r.ok) {
      onProblem(r.errors);
      return;
    }
    onProblem([]);
    setRaw('');
    setManual(false);
    const cards = join(held, r.cards);
    if (r.cut) return setNow({ place, at: Date.now(), cards });
    setNow(null);
    await onCards(cards);
  };
  const paste = async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setManual(true);
      window.setTimeout(() => ref.current?.focus(), 50);
      return;
    }
    if (!text.trim()) return onProblem(['Die Zwischenablage ist leer. Kopier zuerst die Antwort im Chat.']);
    await submit(text); // if it was the wrong text, the button stays: copy again, tap again
  };
  const takeHeld = async () => {
    setNow(null);
    await onCards(held);
  };

  const leave = () => {
    setNow(null);
    onProblem([]);
    onLeave();
  };

  const body = (
    <section className="mt-6">
      <p role="status">
        {held.length > 0
          ? `Die Antwort bricht nach ${held.length} ${held.length === 1 ? 'Eintrag' : 'Einträgen'} ab. Schreib im Chat „weiter“ und füg den Rest auch ein.`
          : now
            ? attach
            : hint}
      </p>
      {held.length > 0 && (
        <button type="button" className="min-h-12 text-sm underline underline-offset-4" onClick={() => void takeHeld()}>
          Ohne den Rest weitermachen
        </button>
      )}
      <div className="mt-2">
        {now || manual ? (
          <>
            <Disclosure open={manual} onToggle={() => setManual((v) => !v)}>
              Von Hand einfügen
            </Disclosure>
            {now && (
              <button type="button" className="block min-h-12 text-sm underline underline-offset-4" onClick={() => void copy()}>
                {copies > 1 ? 'Nochmal kopiert' : 'Prompt nochmal kopieren'}
              </button>
            )}
          </>
        ) : (
          <Disclosure open={show} onToggle={() => setShow((v) => !v)}>
            Prompt ansehen
          </Disclosure>
        )}
      </div>
      {show && !now && !manual && (
        <pre className="fade-in mt-1 whitespace-pre-wrap break-words font-[inherit] text-sm leading-relaxed text-muted">{prompt}</pre>
      )}
      {manual && (
        <textarea
          ref={ref}
          rows={6}
          className={`${inputClass} fade-in`}
          placeholder="Antwort aus dem Chat"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          spellCheck={false}
          aria-label="Antwort aus dem Chat"
        />
      )}
    </section>
  );
  const footer =
    manual && raw.trim() ? (
      <PrimaryButton className="w-full" onClick={() => void submit(raw)}>
        Weiter
      </PrimaryButton>
    ) : (
      <div>
        <PrimaryButton className="w-full" onClick={() => void (now ? paste() : copy())}>
          {!now ? 'Prompt kopieren' : held.length > 0 ? 'Rest einfügen' : 'Antwort einfügen'}
        </PrimaryButton>
        <QuietButton className="mt-1 w-full" onClick={() => void (now ? leave() : paste())}>
          {now ? 'Abbrechen' : 'Antwort einfügen'}
        </QuietButton>
      </div>
    );
  /** The prompt is a different one now: what was copied no longer fits. */
  const restart = () => {
    if (now) setNow(null);
    onProblem([]);
  };
  return { body, footer, restart, unfinished: held.length > 0 };
}

/** What still keeps an answer from being used; scrolls into view. */
export function Problems({ errors }: { errors: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [errors]);
  if (!errors.length) return null;
  return (
    <div ref={ref} className="mt-4" role="status">
      <Notice>
        {errors.length === 1 ? (
          <p>{errors[0]}</p>
        ) : (
          <>
            <p className="font-semibold text-ink">Das passt noch nicht:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {errors.slice(0, 8).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </>
        )}
        {errors.length > 8 && <p className="mt-1">… und {errors.length - 8} weitere.</p>}
      </Notice>
    </div>
  );
}
