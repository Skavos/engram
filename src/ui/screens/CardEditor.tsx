import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { createCard, createSiblings, deleteCard, keepCard, setSuspended, slippingOf, updateCard, type CardInput } from '../../db/repo';
import { pruneMedia, saveMedia } from '../../db/media';
import type { MediaRow } from '../../db/db';
import { occlusionCards } from '../../anki/images';
import { clozeCards } from '../../core/cloze';
import type { Card, CardType, Weight } from '../../core/types';
import { CardSides } from '../components/CardSides';
import { TopicInput } from '../components/TopicInput';
import { ClozeInput } from '../components/ClozeInput';
import { ChoiceTabs, IndexCard, NameTab } from '../components/IndexCard';
import { OcclusionInput, type Area } from '../components/OcclusionInput';
import { WEIGHT_LABEL } from '../labels';
import { Chip, Field, Header, inputClass, Menu, Notice, Page, PrimaryButton, QuietButton, Row, TextArea } from '../components/ui';
import { toneOf } from '../../core/tones';
import { isRoundPaused } from '../paused';
import { navigate, type Route } from '../router';

const WEIGHTS: Weight[] = [1, 2, 3];

/** „Lückentext“ and „Bild verdecken“ are ways to make cards; the results are ordinary cards. */
type Making = CardType | 'cloze' | 'occlusion';

const TYPES: Array<{ t: Making; label: string; only?: 'mint' | 'new' }> = [
  { t: 'basic', label: 'Frage' },
  { t: 'cloze', label: 'Lückentext', only: 'new' },
  { t: 'occlusion', label: 'Bild', only: 'new' },
  { t: 'method', label: 'Methode', only: 'mint' },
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
  const slips = useLiveQuery(async () => {
    const c = id ? await db.cards.get(id) : undefined;
    return !!c && (await slippingOf([c])).size > 0;
  }, [id]);
  const decks = useLiveQuery(() => db.decks.orderBy('name').toArray());
  const [form, setForm] = useState<CardInput | null>(null);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [making, setMaking] = useState<'cloze' | 'occlusion' | null>(null);
  const [cloze, setCloze] = useState<{ text: string; picked: Set<number> }>(NO_CLOZE);
  const [occlusion, setOcclusion] = useState<OcclusionForm>(NO_OCCLUSION);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (form) return;
    if (id && existing) setForm(toInput(existing));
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
  // Opened from a round: every way out leads back into it.
  const toRound = id && isRoundPaused() ? () => history.back() : undefined;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setFailed(false);
    setSaved(null);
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
      setFailed(true);
      setSaving(false);
      return;
    }
    setSaving(false);
    if (id) history.back();
    else {
      setForm({ ...form, front: '', back: '', explanation: '' });
      setCloze(NO_CLOZE);
      setOcclusion(NO_OCCLUSION);
      setSaved(count === 1 ? 'gespeichert' : `${count} gespeichert`);
      setOpenRow(null);
      window.scrollTo({ top: 0 });
    }
  };

  const row = (key: string) => ({ small: true, open: openRow === key, onToggle: () => setOpenRow((o) => (o === key ? null : key)) });
  const chooseType = (t: Making) => {
    const own = t === 'cloze' || t === 'occlusion' ? t : null;
    setMaking(own);
    setSaved(null);
    if (!own) set({ cardType: t === 'basic' ? undefined : (t as CardType) });
  };
  const source = [form.source?.doc, form.source?.page && `S. ${form.source.page}`].filter(Boolean).join(', ');

  return (
    <Page
      route={route}
      tone={deck && toneOf(deck)}
      nav={false}
      footer={
        <PrimaryButton className="w-full" disabled={!valid || saving} onClick={() => void save()}>
          {count > 1 ? `${count} Karten speichern` : 'Speichern'}
        </PrimaryButton>
      }
    >
      <Header
        title={id ? 'Karte bearbeiten' : 'Neue Karte'}
        back={back}
        onBack={toRound}
        menu={
          <>
            <span role="status" className="text-sm text-muted">
              {saved ?? (existing?.suspended ? 'ausgesetzt' : null)}
            </span>
            {id && existing && (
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
                        void deleteCard(id).then(() => (void pruneMedia(), toRound ? toRound() : navigate(back, { replace: true })));
                      }
                    },
                  },
                ]}
              />
            )}
          </>
        }
      />
      {failed && (
        <div className="mt-2" role="alert">
          <Notice>Das hat nicht geklappt, es wurde nichts gespeichert.</Notice>
        </div>
      )}

      <IndexCard
        className="mt-4"
        tabs={
          types.length > 1 ? (
            <ChoiceTabs label="Art der Karte" options={types.map(({ t, label }) => ({ value: t, label }))} value={type} onChange={chooseType} />
          ) : (
            <NameTab>{deck?.name}</NameTab>
          )
        }
      >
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
          <CardSides
            type={form.cardType ?? 'basic'}
            front={form.front}
            back={form.back}
            steps={form.steps}
            onFront={(front) => setForm((f) => f && { ...f, front })}
            onBack={(b) => setForm((f) => f && { ...f, back: b })}
            onSteps={(steps) => set({ steps })}
          />
        )}
      </IndexCard>

      {id && slips && (
        <div className="flex items-center justify-between gap-2 border-b border-line text-sm text-muted">
          <span className="py-3">Hakt immer wieder. Kürzer fragen oder aufteilen hilft oft.</span>
          <QuietButton className="-mr-3 shrink-0 !px-3 !text-sm" onClick={() => void keepCard(id)}>
            Passt so
          </QuietButton>
        </div>
      )}

      <Row name="Wichtigkeit" value={WEIGHT_LABEL[form.weight]} {...row('weight')}>
        <div className="flex flex-wrap gap-2">
          {WEIGHTS.map((w) => (
            <Chip key={w} active={form.weight === w} onClick={() => set({ weight: w })}>
              {WEIGHT_LABEL[w]}
            </Chip>
          ))}
        </div>
      </Row>
      <Row name="Erklärung" value={openRow === 'note' ? '' : form.explanation?.trim() || 'keine'} {...row('note')}>
        <TextArea
          rows={1}
          aria-label="Erklärung"
          placeholder="In eigenen Worten oder ein Beispiel"
          value={form.explanation ?? ''}
          onChange={(e) => set({ explanation: e.target.value })}
        />
      </Row>
      <Row name="Quelle" value={source || 'keine'} {...row('source')}>
        <div className="grid grid-cols-[1fr_5rem] gap-6">
          <Field label="Dokument">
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
      </Row>
      <Row name="Thema" value={form.topic || 'keins'} {...row('topic')}>
        <TopicInput deckId={form.deckId} value={form.topic ?? ''} onChange={(topic) => set({ topic })} />
      </Row>
      {decks && decks.length > 1 && (
        <Row name="Fach" value={deck?.name} {...row('deck')}>
          <div className="flex flex-wrap gap-2">
            {decks.map((d) => (
              <Chip key={d.id} tone={toneOf(d)} active={d.id === form.deckId} onClick={() => set({ deckId: d.id })}>
                {d.name}
              </Chip>
            ))}
          </div>
        </Row>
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
