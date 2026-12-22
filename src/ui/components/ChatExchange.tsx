import { useEffect, useRef, useState } from 'react';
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

/**
 * Step „Antwort einfügen“: the way back. The answer is usually on the clipboard already – one tap
 * instead of long-press and paste; the text field is only the fallback.
 * `onAnswer` returns false if the text could not be used (then it is shown for a look).
 */
export function usePasteAnswer({
  onAnswer,
  onProblem,
  check,
}: {
  onAnswer: (text: string) => Promise<boolean>;
  onProblem: (errors: string[]) => void;
  /** Something to settle before pasting makes sense. */
  check?: () => string | null;
}) {
  const [manual, setManual] = useState(false);
  const [raw, setRaw] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  const submit = async (text: string) => {
    if (await onAnswer(text)) setRaw('');
    else setManual(true);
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

  const step = (title: string, placeholder: string) => (
    <section className="mt-8">
      <h2 className="value">{title}</h2>
      <p className="mt-1 text-sm text-muted">Die Antwort im Chat kopieren, dann unten tippen.</p>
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
        Antwort einfügen
      </PrimaryButton>
    );
  return { step, button };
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
