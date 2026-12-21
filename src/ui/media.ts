import { db } from '../db/db';

/**
 * Object URLs for card images (IndexedDB → <img src>). Each image is read once per app run;
 * a missing one shows a quiet placeholder instead of a broken-image icon.
 */
const urls = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

function urlFor(name: string): Promise<string | null> {
  const known = urls.get(name);
  if (known) return Promise.resolve(known);
  let p = pending.get(name);
  if (!p) {
    p = db.media
      .get(name)
      .then((m) => {
        if (!m) return null;
        const url = URL.createObjectURL(new Blob([m.bytes as BlobPart], { type: m.type }));
        urls.set(name, url);
        return url;
      })
      .catch(() => null)
      .finally(() => pending.delete(name));
    pending.set(name, p);
  }
  return p;
}

/** Fills the `src` of every `img[data-media]` below `root`. */
export function hydrateImages(root: HTMLElement | null): void {
  if (!root) return;
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-media]')) {
    const name = img.dataset.media!;
    const known = urls.get(name);
    if (known) {
      img.src = known;
      continue;
    }
    void urlFor(name).then((url) => {
      if (url) img.src = url;
      else if (img.isConnected) {
        const note = document.createElement('span');
        note.className = 'text-sm text-faint';
        note.textContent = `Bild fehlt (${name})`;
        img.replaceWith(note);
      }
    });
  }
}

/** After an import replaced images with the same name. */
export function forgetMedia(names?: Iterable<string>): void {
  for (const n of names ?? [...urls.keys()]) {
    const u = urls.get(n);
    if (u) URL.revokeObjectURL(u);
    urls.delete(n);
  }
}
