import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { createCard, createSiblings, deleteCard, keepCard, setSuspended, updateCard, type CardInput } from '../../db/repo';
import { pruneMedia, saveMedia } from '../../db/media';
import type { MediaRow } from '../../db/db';
import { occlusionCards } from '../../anki/images';
import { clozeCards } from '../../core/cloze';
import { isLeech } from '../../core/leech';
import type { Card, CardType, Weight } from '../../core/types';
import { CardAnswer, CardPrompt } from '../components/CardFace';
import { ClozeInput } from '../components/ClozeInput';
import { Markdown } from '../components/Markdown';
import { OcclusionInput, type Area } from '../components/OcclusionInput';
import { PictureField } from '../components/PictureField';
import { WEIGHT_LABEL } from '../labels';
import { Chip, Disclosure, Field, Header, inputClass, Menu, Page, PrimaryButton, QuietButton, Segmented, TextArea } from '../components/ui';
import { toneOf } from '../../core/tones';
import { navigate, type Route } from '../router';

const WEIGHTS: Weight[] = [1, 2, 3];

/** „Lückentext“ and „Bild verdecken“ are ways to make cards; the results are ordinary cards. */
type Making = CardType | 'cloze' | 'occlusion';

const TYPES: Array<{ t: Making; label: string; only?: 'mint' | 'new' }> = [
  { t: 'basic', label: 'Frage' },
  { t: 'cloze', label: 'Lückentext', only: 'new' },
  { t: 'occlusion', label: 'Bild verdecken', only: 'new' },
  { t: 'method', label: 'Methode erkennen', only: 'mint' },
  { t: 'steps', label: 'Lösungsweg', only: 'mint' },
];

interface OcclusionForm {
  picture: MediaRow | null;
  areas: Area[];
  title: string;
}
const NO_CLOZE = { text: '', picked: new Set<number>() };
const NO_OCCLUSION: OcclusionForm = { picture: null, areas: [], title: '' };

export function CardEditor({ route, id, deckId }: { route: Route; id?: string; deckId?: string }) {
  const existing = useLiveQuery(async (): Promise<Card | null> => (id ? ((await db.cards.get(id)) ?? null) : null), [id]);
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const [form, setForm] = useState<CardInput | null>(null);
  const [preview, setPreview] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [making, setMaking] = useState<'cloze' | 'occlusion' | null>(null);
  const [cloze, setCloze] = useState<{ text: string; picked: Set<number> }>(NO_CLOZE);
  const [occlusion, setOcclusion] = useState<OcclusionForm>(NO_OCCLUSION);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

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
  const type: Making = making ?? form.cardType ?? 'basic';
  const stepLines = (form.steps ?? []).filter((s) => s.trim());
  const gapCards = making === 'cloze' ? clozeCards(cloze.text, cloze.picked) : [];
  const count = making === 'cloze' ? gapCards.length : making === 'occlusion' ? occlusion.areas.length : 1;
  const valid = making
    ? count > 0
    : !!form.front.trim() && !!form.back.trim() && (type !== 'steps' || stepLines.length >= 2);
  const deck = decks?.find((d) => d.id === form.deckId);
  const deckKind = deck?.kind;
  const types = TYPES.filter(
    ({ t, only }) => t === type || !only || (only === 'new' ? !id : deckKind === 'mint'),
  );
  const back: Route = { name: 'deck', id: form.deckId };

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const common = { ...form, cardType: undefined, steps: undefined };
      if (making === 'cloze') await createSiblings(common, gapCards);
      else if (making === 'occlusion') {
        const made = await occlusionCards(occlusion.picture!, occlusion.areas, occlusion.title);
        await saveMedia(made.media);
        await createSiblings(common, made.cards);
      } else if (id) {
        await updateCard(id, form);
        void pruneMedia();
      } else await createCard(form);
    } catch {
      setSaved('Das hat nicht geklappt – es wurde nichts gespeichert.');
      setSaving(false);
      return;
    }
    setSaving(false);
    if (id) history.back();
    else {
      setForm({ ...form, front: '', back: '', explanation: '' });
      setCloze(NO_CLOZE);
      setOcclusion(NO_OCCLUSION);
      setSaved(count === 1 ? 'Gespeichert.' : `${count} Karten gespeichert.`);
      setPreview(false);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <Page
      route={route}
      tone={deck && toneOf(deck)}
      nav={false}
      footer={
        <PrimaryButton className="w-full" disabled={!valid || saving} onClick={() => void save()}>
          {id ? 'Speichern' : count > 1 ? `${count} Karten speichern` : 'Speichern & nächste'}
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
                      void deleteCard(id).then(() => (void pruneMedia(), navigate(back, { replace: true })));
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

      <p role="status" className="text-sm text-muted">
        {saved}
      </p>
      {!making && (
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
      )}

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
          {types.length > 1 && (
            <div>
              <span className="mb-1 block text-sm font-semibold text-muted">Kartentyp</span>
              <div className="flex flex-wrap gap-2">
                {types.map(({ t, label }) => (
                  <Chip
                    key={t}
                    active={type === t}
                    onClick={() => {
                      const own = t === 'cloze' || t === 'occlusion' ? t : null;
                      setMaking(own);
                      setSaved(null);
                      if (!own) set({ cardType: t === 'basic' ? undefined : (t as CardType) });
                    }}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
              {type === 'steps' && (
                <span className="mt-1 block text-sm text-muted">Beim Lernen werden die letzten Schritte verdeckt.</span>
              )}
            </div>
          )}
          {making === 'cloze' && <ClozeInput {...cloze} onChange={(text, picked) => setCloze({ text, picked })} />}
          {making === 'occlusion' && (
            <OcclusionInput
              {...occlusion}
              onPicture={(picture) => setOcclusion((o) => ({ ...o, picture, areas: [] }))}
              onAreas={(areas) => setOcclusion((o) => ({ ...o, areas }))}
              onTitle={(title) => setOcclusion((o) => ({ ...o, title }))}
            />
          )}
          {!making && (
            <PictureField
              label={type === 'method' || type === 'steps' ? 'Aufgabe' : 'Frage'}
              hint="**fett** = Kernbegriff, $…$ = Formel"
              value={form.front}
              onChange={(front) => setForm((f) => f && { ...f, front })}
            />
          )}
          {type === 'steps' && (
            <Field label="Lösungsweg" hint="Ein Schritt pro Zeile, mindestens zwei.">
              <TextArea
                rows={4}
                value={(form.steps ?? []).join('\n')}
                onChange={(e) => set({ steps: e.target.value.split('\n') })}
              />
            </Field>
          )}
          {!making && (
            <PictureField
              label={type === 'method' ? 'Passendes Verfahren' : type === 'steps' ? 'Kernidee' : 'Antwort'}
              hint={
                type === 'method'
                  ? 'Verfahren + woran man es erkennt.'
                  : type === 'steps'
                    ? 'Der Trick in einem Satz.'
                    : 'Höchstens zwei Sätze.'
              }
              value={form.back}
              onChange={(back) => setForm((f) => f && { ...f, back })}
            />
          )}
          <Field label="Eigene Notiz (optional)">
            <TextArea
              rows={2}
              placeholder="In eigenen Worten oder ein Beispiel"
              value={form.explanation ?? ''}
              onChange={(e) => set({ explanation: e.target.value })}
            />
          </Field>
          <div>
            <span className="mb-1 block text-sm font-semibold text-muted">Wie wichtig für den Test?</span>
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
