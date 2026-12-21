import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { createCard, deleteCard, keepCard, setSuspended, updateCard, type CardInput } from '../../db/repo';
import { isLeech } from '../../core/leech';
import type { Card, CardType, Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { Markdown } from '../components/Markdown';
import { WEIGHT_LABEL } from '../labels';
import { Chip, Disclosure, Field, Header, inputClass, Menu, Page, PrimaryButton, QuietButton, Segmented } from '../components/ui';
import { navigate, type Route } from '../router';

const WEIGHTS: Weight[] = [1, 2, 3];

const TYPES: Array<{ t: CardType; label: string }> = [
  { t: 'basic', label: 'Frage – Antwort' },
  { t: 'method', label: 'Methode erkennen' },
  { t: 'steps', label: 'Lösungsweg' },
];

export function CardEditor({ route, id, deckId }: { route: Route; id?: string; deckId?: string }) {
  const existing = useLiveQuery(async (): Promise<Card | null> => (id ? ((await db.cards.get(id)) ?? null) : null), [id]);
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const [form, setForm] = useState<CardInput | null>(null);
  const [preview, setPreview] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (form) return;
    if (id && existing) {
      setForm(toInput(existing));
      setMoreOpen(!!(existing.source?.doc || existing.topic));
    }
    if (!id && deckId) setForm({ deckId, front: '', back: '', weight: 1 });
  }, [id, deckId, existing, form]);

  if (!form) return <Page route={route}>{null}</Page>;
  const set = (patch: Partial<CardInput>) => setForm({ ...form, ...patch });
  const type = form.cardType ?? 'basic';
  const stepLines = (form.steps ?? []).filter((s) => s.trim());
  const valid = !!form.front.trim() && !!form.back.trim() && (type !== 'steps' || stepLines.length >= 2);
  const deckKind = decks?.find((d) => d.id === form.deckId)?.kind;
  const showTypes = deckKind === 'mint' || type !== 'basic';
  const back: Route = { name: 'deck', id: form.deckId };

  const save = async () => {
    if (!valid) return;
    if (id) await updateCard(id, form);
    else await createCard(form);
    if (id) history.back();
    else {
      setForm({ ...form, front: '', back: '', explanation: '' });
      setPreview(false);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <Page
      route={route}
      nav={false}
      footer={
        <PrimaryButton className="w-full" disabled={!valid} onClick={() => void save()}>
          {id ? 'Speichern' : 'Speichern & nächste'}
        </PrimaryButton>
      }
    >
      <Header
        title={id ? 'Karte bearbeiten' : 'Neue Karte'}
        back={back}
        menu={
          id && existing ? (
            <Menu
              items={[
                {
                  label: existing.suspended ? 'Wieder aktivieren' : 'Aussetzen',
                  onSelect: () => void setSuspended(id, !existing.suspended),
                },
                {
                  label: 'Löschen',
                  onSelect: () => {
                    if (window.confirm('Diese Karte samt Verlauf löschen?')) {
                      void deleteCard(id).then(() => navigate(back, { replace: true }));
                    }
                  },
                },
              ]}
            />
          ) : undefined
        }
      />
      {existing?.suspended && <p className="mb-2 text-sm text-muted">Diese Karte ist ausgesetzt.</p>}
      {id && existing && isLeech(existing) && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-sunk py-1 pl-4 pr-1 text-sm text-muted">
          <span>Hakt immer wieder – kürzer fragen, aufteilen oder ein Beispiel dazu?</span>
          <QuietButton className="shrink-0 px-3" onClick={() => void keepCard(id)}>
            Passt so
          </QuietButton>
        </div>
      )}

      <Segmented
        className="mt-2"
        label="Ansicht"
        value={preview ? 'preview' : 'edit'}
        onChange={(v) => setPreview(v === 'preview')}
        options={[
          { value: 'edit', label: 'Bearbeiten' },
          { value: 'preview', label: 'Vorschau', disabled: !valid },
        ]}
      />

      {preview ? (
        <div className="mt-6 space-y-6">
          <CardPrompt card={{ ...form, steps: stepLines }} successes={0} />
          <div className="border-t border-line pt-6">
            <CardAnswer card={{ ...form, steps: stepLines }} successes={0} />
          </div>
          {form.explanation && <Markdown text={form.explanation} className="text-muted" />}
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {showTypes && (
            <div>
              <span className="mb-1 block text-sm font-medium text-muted">Kartentyp</span>
              <div className="flex flex-wrap gap-2">
                {TYPES.map(({ t, label }) => (
                  <Chip key={t} active={type === t} onClick={() => set({ cardType: t === 'basic' ? undefined : t })}>
                    {label}
                  </Chip>
                ))}
              </div>
              {type === 'steps' && (
                <span className="mt-1 block text-xs text-faint">Beim Lernen werden die letzten Schritte verdeckt.</span>
              )}
            </div>
          )}
          <Field label={type === 'method' ? 'Aufgabe' : type === 'steps' ? 'Aufgabe' : 'Frage'} hint="**fett** = Kernbegriff · $…$ = Formel">
            <textarea rows={3} className={inputClass} value={form.front} onChange={(e) => set({ front: e.target.value })} />
          </Field>
          {type === 'steps' && (
            <Field label="Lösungsweg" hint="Ein Schritt pro Zeile, mindestens zwei.">
              <textarea
                rows={5}
                className={inputClass}
                value={(form.steps ?? []).join('\n')}
                onChange={(e) => set({ steps: e.target.value.split('\n') })}
              />
            </Field>
          )}
          <Field
            label={type === 'method' ? 'Passendes Verfahren' : type === 'steps' ? 'Kernidee' : 'Antwort'}
            hint={
              type === 'method'
                ? 'Verfahren + woran man es erkennt.'
                : type === 'steps'
                  ? 'Der Trick in einem Satz.'
                  : 'Höchstens zwei Sätze.'
            }
          >
            <textarea rows={3} className={inputClass} value={form.back} onChange={(e) => set({ back: e.target.value })} />
          </Field>
          <Field label="Eigene Notiz (optional)">
            <textarea
              rows={2}
              placeholder="In eigenen Worten oder ein Beispiel"
              className={inputClass}
              value={form.explanation ?? ''}
              onChange={(e) => set({ explanation: e.target.value })}
            />
          </Field>
          <div>
            <span className="mb-1 block text-sm font-medium text-muted">Wie wichtig für den Test?</span>
            <div className="flex flex-wrap gap-2">
              {WEIGHTS.map((w) => (
                <Chip key={w} active={form.weight === w} onClick={() => set({ weight: w })}>
                  {WEIGHT_LABEL[w]}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <Disclosure open={moreOpen} onToggle={() => setMoreOpen((o) => !o)}>
              {decks && decks.length > 1 ? 'Quelle, Thema, Fach' : 'Quelle und Thema'}
            </Disclosure>
          </div>
          {moreOpen && (
            <div className="fade-in space-y-5">
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <Field label="Quelle (Dokument)">
              <input
                className={inputClass}
                value={form.source?.doc ?? ''}
                onChange={(e) => set({ source: { doc: e.target.value, page: form.source?.page } })}
              />
            </Field>
            <Field label="Seite">
              <input
                inputMode="numeric"
                className={inputClass}
                value={form.source?.page ?? ''}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  set({ source: { doc: form.source?.doc ?? '', page: Number.isFinite(n) && n > 0 ? n : undefined } });
                }}
              />
            </Field>
          </div>
          <Field label="Thema (optional)">
            <input className={inputClass} value={form.topic ?? ''} onChange={(e) => set({ topic: e.target.value })} />
          </Field>
          {decks && decks.length > 1 && (
            <Field label="Fach">
              <select className={inputClass} value={form.deckId} onChange={(e) => set({ deckId: e.target.value })}>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
            </div>
          )}
        </div>
      )}
    </Page>
  );
}

function toInput(c: Card): CardInput {
  return {
    deckId: c.deckId,
    front: c.front,
    back: c.back,
    explanation: c.explanation,
    source: c.source,
    topic: c.topic,
    cardType: c.cardType,
    steps: c.steps,
    weight: c.weight,
  };
}
