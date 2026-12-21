import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { addDrafts } from '../../db/repo';
import { IMPORT_PROMPT, parseImport } from '../../db/importSchema';
import { navigate, type Route } from '../router';
import { Chip, Header, inputClass, Notice, Page, PrimaryButton, SecondaryButton } from '../components/ui';
import { NewDeckForm } from './Decks';

export function Import({ route, deckId }: { route: Route; deckId?: string }) {
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const [picked, setPicked] = useState<string | undefined>(deckId);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [raw, setRaw] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errors.length) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [errors]);

  const target = picked ?? (decks?.length === 1 ? decks[0]!.id : undefined);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(IMPORT_PROMPT);
    } catch {
      // Fallback for browsers without clipboard permission
      const ta = document.createElement('textarea');
      ta.value = IMPORT_PROMPT;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const submit = async () => {
    if (!target) {
      setErrors(['Wähle zuerst das Fach, in das die Karten sollen.']);
      return;
    }
    const r = parseImport(raw);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors([]);
    await addDrafts(target, r.cards);
    setRaw('');
    navigate({ name: 'review' });
  };

  return (
    <Page
      route={route}
      footer={
        <PrimaryButton className="w-full" disabled={!raw.trim()} onClick={() => void submit()}>
          Weiter zum Prüfen
        </PrimaryButton>
      }
    >
      <Header title="Karten importieren" />

      <section className="mt-2">
        <h2 className="text-sm font-medium text-muted">1 · Fach</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {decks?.map((d) => (
            <Chip key={d.id} active={target === d.id} onClick={() => setPicked(d.id)}>
              {d.name}
            </Chip>
          ))}
          {!adding && <Chip onClick={() => setAdding(true)}>+ Neues Fach</Chip>}
        </div>
        {adding && (
          <NewDeckForm
            onDone={() => setAdding(false)}
            onCreated={(id) => {
              setPicked(id);
            }}
          />
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-medium text-muted">2 · Prompt kopieren</h2>
        <p className="mt-1 text-sm text-faint">
          In Claude oder Gemini einfügen, dein Skript oder deine Folien anhängen und abschicken.
        </p>
        <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-2xl bg-sunk p-4 text-xs leading-relaxed text-muted">
          {IMPORT_PROMPT}
        </pre>
        <SecondaryButton className="mt-3 w-full" onClick={() => void copy()}>
          {copied ? 'Kopiert ✓' : 'Prompt kopieren'}
        </SecondaryButton>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-medium text-muted">3 · Ergebnis einfügen</h2>
        <textarea
          rows={8}
          className={`${inputClass} mt-2 font-mono text-sm`}
          placeholder='[{"front": "…", "back": "…", "source": {"doc": "…", "page": 1}, "topic": "…"}]'
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          spellCheck={false}
          aria-label="JSON aus dem Chat"
        />
        {errors.length > 0 && (
          <div ref={errorRef} className="mt-3" role="status">
            <Notice>
              <p className="font-medium text-ink">Fast geschafft – ein paar Dinge passen noch nicht:</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {errors.slice(0, 8).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {errors.length > 8 && <p className="mt-1">… und {errors.length - 8} weitere.</p>}
            </Notice>
          </div>
        )}
        <p className="mt-3 text-xs text-faint">
          Importierte Karten landen zuerst in „Prüfen“ – aktiv werden sie erst, wenn du sie durchgesehen hast.
        </p>
      </section>
    </Page>
  );
}
