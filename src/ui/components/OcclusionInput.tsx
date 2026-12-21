import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { pictureFromFile } from '../../anki/images';
import type { MediaRow } from '../../db/db';
import { PICTURE_ERROR, usePicturePicker } from './PictureField';
import { AddButton, Field, Notice, QuietButton, TextArea } from './ui';

/** Fractions of the picture (0–1). */
export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Smaller drags are taps. */
const MIN_PX = 12;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Choose a picture, drag over what should be hidden; tapping an area removes it. */
export function OcclusionInput({
  picture,
  areas,
  title,
  onPicture,
  onAreas,
  onTitle,
}: {
  picture: MediaRow | null;
  areas: Area[];
  title: string;
  onPicture: (p: MediaRow) => void;
  onAreas: (a: Area[]) => void;
  onTitle: (t: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<Area | null>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const { input, open } = usePicturePicker((file) => {
    setError(false);
    pictureFromFile(file).then(onPicture, () => setError(true));
  });

  useEffect(() => {
    if (!picture) return setUrl(null);
    const u = URL.createObjectURL(new Blob([picture.bytes as BlobPart], { type: picture.type }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [picture]);

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height), w: r.width, h: r.height };
  };
  const areaTo = (e: PointerEvent): Area => {
    const s = start.current!;
    const p = at(e);
    return { left: Math.min(s.x, p.x), top: Math.min(s.y, p.y), width: Math.abs(p.x - s.x), height: Math.abs(p.y - s.y) };
  };

  const down = (e: PointerEvent) => {
    if (start.current || !e.isPrimary) return;
    const p = at(e);
    start.current = { id: e.pointerId, x: p.x, y: p.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (start.current?.id === e.pointerId) setDraft(areaTo(e));
  };
  const up = (e: PointerEvent) => {
    if (start.current?.id !== e.pointerId) return;
    const a = areaTo(e);
    const { w, h } = at(e);
    const s = start.current;
    start.current = null;
    setDraft(null);
    if (a.width * w >= MIN_PX && a.height * h >= MIN_PX) onAreas([...areas, a]);
    else if (a.width * w < MIN_PX && a.height * h < MIN_PX) {
      const hit = areas.findLastIndex((r) => s.x >= r.left && s.x <= r.left + r.width && s.y >= r.top && s.y <= r.top + r.height);
      if (hit >= 0) onAreas(areas.filter((_, i) => i !== hit));
    }
  };
  const cancel = () => {
    start.current = null;
    setDraft(null);
  };

  const style = (a: Area) => ({ left: `${a.left * 100}%`, top: `${a.top * 100}%`, width: `${a.width * 100}%`, height: `${a.height * 100}%` });

  return (
    <div className="space-y-5">
      {error && <Notice>{PICTURE_ERROR}</Notice>}
      {!url ? (
        <AddButton className="w-full" onClick={open}>
          Bild wählen
        </AddButton>
      ) : (
        <>
          <div>
            <p className="mb-2 text-sm font-semibold text-muted">Zieh über das, was verdeckt sein soll</p>
            <div className="text-center">
              <div
                ref={box}
                className="relative inline-block max-w-full touch-none select-none align-top"
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={cancel}
              >
                <img src={url} alt="Dein Bild" draggable={false} className="block max-h-[60vh] max-w-full rounded-lg" />
                {areas.map((a, i) => (
                  <span key={i} className="occlusion-area" style={style(a)}>
                    {i + 1}
                  </span>
                ))}
                {draft && <span className="occlusion-area" style={style(draft)} />}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <span className="text-sm text-muted">
                {areas.length ? 'Antippen entfernt eine Fläche.' : 'Jede Fläche wird eine eigene Karte.'}
              </span>
              <QuietButton className="!px-0 !text-sm" onClick={open}>
                Anderes Bild
              </QuietButton>
            </div>
          </div>
          <Field label="Frage zum Bild (optional)">
            <TextArea rows={1} placeholder="z. B. Was liegt hier?" value={title} onChange={(e) => onTitle(e.target.value)} />
          </Field>
        </>
      )}
      {input}
    </div>
  );
}
