import { useId, useRef, useState } from 'react';
import { pictureFromFile } from '../../anki/images';
import { toggleStrong } from '../../core/strong';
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

/** Text that looks different on the finished card; only then a preview tells you something. */
const MARKUP = /\*\*|\$|`|^\s*(\||[-*] |\d+\. )/m;

const tool = 'flex size-12 items-center justify-center text-muted transition-colors duration-150 hover:text-ink';
const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** One side of a card to write on: marks the key term, holds pictures, shows formulas as they will look. */
export function SideField({
  label,
  placeholder,
  value,
  onChange,
  pictures: allowPictures = true,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  pictures?: boolean;
}) {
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
  const mark = () => {
    const el = document.getElementById(id) as HTMLTextAreaElement;
    const r = toggleStrong(text, el.selectionStart, el.selectionEnd);
    if (r.text === text) return;
    onChange(joinPictures(r.text, pictures));
    window.requestAnimationFrame(() => el.setSelectionRange(r.from, r.to));
  };

  return (
    <div>
      <div className="flex min-h-12 items-center">
        <label htmlFor={id} className="flex-1 text-sm text-muted">
          {label}
        </label>
        {text.trim() && (
          // Keeps the keyboard and the selection: the field must not lose focus.
          <button type="button" aria-label={`Kernbegriff markieren (${label})`} className={tool} onPointerDown={(e) => e.preventDefault()} onClick={mark}>
            <svg width="22" height="22" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
              <path d="M9 13.5l7.5-9 3.5 3-7.5 9H9v-3zM9 16.5L7 19M4 20.5h16" />
            </svg>
          </button>
        )}
        {allowPictures && (
          <button type="button" aria-label={`Bild hinzufügen (${label})`} onClick={open} className={`${tool} -mr-3`}>
            <svg width="22" height="22" viewBox="0 0 24 24" {...stroke} aria-hidden="true">
              <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
              <circle cx="9" cy="10" r="1.5" />
              <path d="M4 17l4.5-4 3.5 3 3-2.5 5 4" />
            </svg>
          </button>
        )}
      </div>
      <TextArea
        id={id}
        rows={1}
        className="!min-h-10 !pt-0 !text-lg"
        placeholder={placeholder}
        value={text}
        onChange={(e) => onChange(joinPictures(e.target.value, pictures))}
      />
      {MARKUP.test(text) && (
        <div className="mt-3" aria-label={`Vorschau ${label}`} role="group">
          <Markdown text={text} />
        </div>
      )}
      {pictures.map((name) => (
        <div key={name} className="mt-3">
          <Markdown text={imageRef(name)} />
          <QuietButton className="-ml-2 !px-2 !text-sm" onClick={() => onChange(joinPictures(text, pictures.filter((p) => p !== name)))}>
            Bild entfernen
          </QuietButton>
        </div>
      ))}
      {error && (
        <p className="mt-1 text-sm text-muted" role="status">
          {PICTURE_ERROR}
        </p>
      )}
      {input}
    </div>
  );
}
