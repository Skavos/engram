import { useEffect, useRef, useState } from 'react';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { Disclosure, inputClass, Notice, PrimaryButton, QuietButton } from './ui';

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/**
 * Where the exchange with the chat stands. Android may drop the app while you are over there, so
 * it is remembered (for a day): that the prompt is out, and the part of an answer that broke off.
 */
const KEY = 'engram.chat';
interface Exchange {
  /** The screen (and deck) it belongs to. */
  place: string;
  at: number;
  cards: ImportCard[];
}
function readExchange(place: string): Exchange | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Exchange | null;
    return x?.place === place && Date.now() - x.at < 24 * 3600_000 ? x : null;
  } catch {
    return null;
  }
}
function writeExchange(x: Exchange | null) {
  try {
    if (x) localStorage.setItem(KEY, JSON.stringify(x));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: kept in memory only */
  }
}

/** Continued answers sometimes repeat the last card. */
function join(a: ImportCard[], b: ImportCard[]): ImportCard[] {
  const seen = new Set(a.map((c) => `${c.front}\n${c.back}`));
  return [...a, ...b.filter((c) => !seen.has(`${c.front}\n${c.back}`))];
}

/**
 * Prompt out, answer back. One next step at a time: first the prompt is the main button, once it
 * is copied the answer is. The answer is usually on the clipboard already – one tap instead of
 * long-press and paste; the text field is only the fallback.
 */
export function useChat({
  place,
  prompt,
  hint,
  attach,
  onCards,
  onProblem,
  onLeave,
  check,
  allowEmpty,
}: {
  place: string;
  prompt: string;
  /** What to do with the prompt. */
  hint: string;
  /** The same once it is copied. */
  attach: string;
  onCards: (cards: ImportCard[]) => Promise<void>;
  onProblem: (errors: string[]) => void;
  /** Out of a started exchange. */
  onLeave: () => void;
  /** Something to settle first. */
  check?: () => string | null;
  allowEmpty?: boolean;
}) {
  const [now, setNowState] = useState(() => readExchange(place));
  const [show, setShow] = useState(false);
  const [manual, setManual] = useState(false);
  const [raw, setRaw] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const setNow = (x: Exchange | null) => {
    setNowState(x);
    writeExchange(x);
  };
  const held = now?.cards ?? [];

  const blocked = () => {
    const problem = check?.();
    if (problem) onProblem([problem]);
    return !!problem;
  };
  const copy = async () => {
    if (blocked()) return;
    await copyText(prompt);
    onProblem([]);
    setShow(false);
    setManual(false);
    setRaw('');
    setNow({ place, at: Date.now(), cards: [] }); // a new prompt starts a new answer
  };
  const submit = async (text: string) => {
    if (text.trim() === prompt.trim()) return onProblem(['Das ist noch der Prompt. Kopier im Chat die Antwort.']);
    const r = parseImport(text, { allowEmpty });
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
    if (blocked()) return;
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
    if (blocked()) return;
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
          ? `Die Antwort bricht nach ${held.length} ${held.length === 1 ? 'Karte' : 'Karten'} ab. Schreib im Chat „weiter“ und füg den Rest auch ein.`
          : now
            ? attach
            : hint}
      </p>
      {held.length > 0 && (
        <button type="button" className="min-h-12 text-sm underline underline-offset-4" onClick={() => void takeHeld()}>
          Nur diese prüfen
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
                Prompt nochmal kopieren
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
      <PrimaryButton className="w-full" onClick={() => void (blocked() || submit(raw))}>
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
  return { body, footer };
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
