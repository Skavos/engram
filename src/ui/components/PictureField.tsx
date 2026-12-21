import { useId, useRef, useState } from 'react';
import { pictureFromFile } from '../../anki/images';
import { imageRef, joinPictures, splitPictures } from '../../core/pictures';
import { saveMedia } from '../../db/media';
import { Markdown } from './Markdown';
import { QuietButton, TextArea } from './ui';

export const PICTURE_ERROR = 'Dieses Bild lässt sich nicht öffnen. Probier es als JPG oder PNG.';

/** Hidden file input for one picture; Android offers camera and gallery. */
export function usePicturePicker(onPick: (file: File) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="hidden"
      aria-hidden="true"
      tabIndex={-1}
      onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) onPick(f);
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

/** Card text with its pictures shown as pictures instead of `![](…)`. */
export function PictureField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const [error, setError] = useState(false);
  const { text, pictures } = splitPictures(value);
  const latest = useRef(value);
  latest.current = value;
  const { input, open } = usePicturePicker((file) => {
    setError(false);
    pictureFromFile(file)
      .then(async (row) => {
        await saveMedia([row]);
        const now = splitPictures(latest.current);
        if (!now.pictures.includes(row.name)) onChange(joinPictures(now.text, [...now.pictures, row.name]));
      })
      .catch(() => setError(true));
  });

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold text-muted">
        {label}
      </label>
      <div className="relative">
        <TextArea id={id} rows={2} className="!pr-14" value={text} onChange={(e) => onChange(joinPictures(e.target.value, pictures))} />
        <button
          type="button"
          aria-label={`Bild zu „${label}“ hinzufügen`}
          onClick={open}
          className="absolute right-1 top-1 flex size-12 items-center justify-center rounded-xl text-muted transition-colors duration-150 hover:text-ink"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
            <circle cx="9" cy="10" r="1.5" />
            <path d="M4 17l4.5-4 3.5 3 3-2.5 5 4" />
          </svg>
        </button>
      </div>
      {pictures.map((name) => (
        <div key={name} className="mt-2">
          <Markdown text={imageRef(name)} />
          <QuietButton className="-ml-2 px-2 text-sm" onClick={() => onChange(joinPictures(text, pictures.filter((p) => p !== name)))}>
            Bild entfernen
          </QuietButton>
        </div>
      ))}
      <span className="mt-1 block text-sm text-muted" role="status">
        {error ? PICTURE_ERROR : hint}
      </span>
      {input}
    </div>
  );
}
