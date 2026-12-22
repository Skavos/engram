import { useEffect, useRef, useState } from 'react';
import { parseImport, type ImportCard } from '../../db/importSchema';
import { Disclosure, inputClass, Notice, PrimaryButton, SecondaryButton } from './ui';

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

/** Step „Prompt kopieren“: the way out to a chat. */
export function CopyPrompt({ title, hint, prompt, onCopied }: { title: string; hint: string; prompt: string; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);
  const copy = async () => {
    await copyText(prompt);
    onCopied?.();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };
  return (
    <section className="mt-8">
      <h2 className="value">{title}</h2>
      <p className="mt-1 text-sm text-muted">{hint}</p>
      <SecondaryButton className="mt-3 w-full" onClick={() => void copy()}>
        {copied ? 'Kopiert' : 'Prompt kopieren'}
      </SecondaryButton>
      <Disclosure className="mt-1" open={show} onToggle={() => setShow((o) => !o)}>
        Prompt ansehen
      </Disclosure>
      {show && (
        <pre className="fade-in mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-sunk p-4 text-sm leading-relaxed text-muted">
          {prompt}
        </pre>
      )}
    </section>
  );
}

/** A long answer that broke off waits for its rest – also if Android drops the app in between. */
const HELD_KEY = 'engram.heldAnswer';
interface Held {
  /** The screen (and deck) it was pasted on. */
  place: string;
  cards: ImportCard[];
}
function readHeld(place: string): ImportCard[] {
  try {
    const h = JSON.parse(localStorage.getItem(HELD_KEY) ?? 'null') as Held | null;
    return h?.place === place ? h.cards : [];
  } catch {
    return [];
  }
}
function writeHeld(place: string, cards: ImportCard[]) {
  try {
    if (cards.length) localStorage.setItem(HELD_KEY, JSON.stringify({ place, cards } satisfies Held));
    else localStorage.removeItem(HELD_KEY);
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
 * Step „Antwort einfügen“: the way back. The answer is usually on the clipboard already – one tap
 * instead of long-press and paste; the text field is only the fallback.
 */
export function usePasteAnswer({
  place,
  onCards,
  onProblem,
  check,
  allowEmpty,
}: {
  place: string;
  onCards: (cards: ImportCard[]) => Promise<void>;
  onProblem: (errors: string[]) => void;
  /** Something to settle before pasting makes sense. */
  check?: () => string | null;
  allowEmpty?: boolean;
}) {
  const [manual, setManual] = useState(false);
  const [raw, setRaw] = useState('');
  const [held, setHeldState] = useState(() => readHeld(place));
  const ref = useRef<HTMLTextAreaElement>(null);
  const setHeld = (cards: ImportCard[]) => {
    setHeldState(cards);
    writeHeld(place, cards);
  };

  const submit = async (text: string) => {
    const r = parseImport(text, { allowEmpty });
    if (!r.ok) {
      onProblem(r.errors);
      setManual(true);
      return;
    }
    onProblem([]);
    setRaw('');
    const cards = join(held, r.cards);
    if (r.cut) return setHeld(cards);
    setHeld([]);
    await onCards(cards);
  };
  const blocked = () => {
    const problem = check?.();
    if (problem) onProblem([problem]);
    return !!problem;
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
    if (!text.trim()) return onProblem(['Die Zwischenablage ist leer. Kopiere zuerst die Antwort im Chat.']);
    setRaw(text);
    await submit(text);
  };
  const takeHeld = async () => {
    if (blocked()) return;
    setHeld([]);
    await onCards(held);
  };

  const step = (title: string, placeholder: string) => (
    <section className="mt-8">
      <h2 className="value">{title}</h2>
      <p className="mt-1 text-sm text-muted">Die Antwort im Chat kopieren, dann unten tippen.</p>
      {held.length > 0 && (
        <div className="mt-3" role="status">
          <Notice>
            <p>
              Die Antwort bricht nach {held.length} {held.length === 1 ? 'Karte' : 'Karten'} ab. Schreib im Chat „weiter“ und füge den Rest auch ein.
            </p>
            <button type="button" className="min-h-12 text-ink underline underline-offset-4" onClick={() => void takeHeld()}>
              Nur diese prüfen
            </button>
          </Notice>
        </div>
      )}
      <Disclosure className="mt-1" open={manual} onToggle={() => setManual((m) => !m)}>
        Von Hand einfügen
      </Disclosure>
      {manual && (
        <textarea
          ref={ref}
          rows={8}
          className={`${inputClass} fade-in mt-1 font-mono text-sm`}
          placeholder={placeholder}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          spellCheck={false}
          aria-label="JSON aus dem Chat"
        />
      )}
    </section>
  );
  const button =
    manual && raw.trim() ? (
      <PrimaryButton className="w-full" onClick={() => void (blocked() || submit(raw))}>
        Weiter zum Prüfen
      </PrimaryButton>
    ) : (
      <PrimaryButton className="w-full" onClick={() => void paste()}>
        {held.length > 0 ? 'Rest einfügen' : 'Antwort einfügen'}
      </PrimaryButton>
    );
  /** A new prompt starts a new answer. */
  const reset = () => {
    if (held.length) setHeld([]);
  };
  return { step, button, reset };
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
            <p className="font-semibold text-ink">Fast geschafft. Ein paar Dinge passen noch nicht:</p>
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
