import { contentHash, type OcclusionShape, type OcclusionSpec } from '../core/anki';
import { imageRef } from '../core/pictures';
import type { MediaRow } from '../db/db';

/**
 * Image handling in the browser: shrink large photos/scans for the phone, and draw image-occlusion
 * cards as two finished pictures (asked area covered / revealed) – no special card type needed.
 */

const MAX_SIDE = 1600;
const KEEP_BELOW_BYTES = 200_000;

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  avif: 'image/avif',
};

export function mimeFor(name: string): string {
  return TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

export function isImage(name: string): boolean {
  return mimeFor(name).startsWith('image/');
}

async function toBlob(canvas: HTMLCanvasElement, transparent: boolean): Promise<Blob | null> {
  const encode = (type: string, q?: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  const webp = await encode('image/webp', 0.85);
  if (webp && webp.type === 'image/webp') return webp;
  return transparent ? encode('image/png') : encode('image/jpeg', 0.85);
}

async function bitmapOf(bytes: Uint8Array, type: string): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes as BlobPart], { type }));
}

function canvasFor(bitmap: ImageBitmap): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; scale: number } {
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx, scale };
}

/** Large raster images are scaled to ≤ 1600 px and stored as WebP; small ones, SVG and GIF stay as they are. */
export async function prepareImage(name: string, bytes: Uint8Array): Promise<{ type: string; bytes: Uint8Array }> {
  const type = mimeFor(name);
  if (bytes.length < KEEP_BELOW_BYTES || type === 'image/svg+xml' || type === 'image/gif' || !type.startsWith('image/')) {
    return { type, bytes };
  }
  try {
    const bitmap = await bitmapOf(bytes, type);
    const { canvas } = canvasFor(bitmap);
    bitmap.close();
    const blob = await toBlob(canvas, type === 'image/png');
    if (!blob || blob.size >= bytes.length) return { type, bytes };
    return { type: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()) };
  } catch {
    return { type, bytes };
  }
}

/** A picture chosen on the phone, checked and shrunk, named by its content. Throws if the format is not readable. */
export async function pictureFromFile(file: File): Promise<MediaRow> {
  const original = new Uint8Array(await file.arrayBuffer());
  const ext = Object.keys(TYPES).find((e) => TYPES[e] === file.type) ?? file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext !== 'svg') (await bitmapOf(original, file.type)).close();
  const { type, bytes } = await prepareImage(`x.${ext}`, original);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  const id = [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { name: `bild-${id}.${Object.keys(TYPES).find((e) => TYPES[e] === type) ?? ext}`, type, bytes };
}

const ASKED_FILL = '#f2c94c';
const ASKED_EDGE = '#8a6a10';
const OTHER_FILL = '#e6e0d3';
const OTHER_EDGE = '#8f8877';
const REVEAL_EDGE = '#2a4a9e';

function path(ctx: CanvasRenderingContext2D, s: OcclusionShape, w: number, h: number, sx: number, sy: number) {
  // Fractions (Anki ≥ 23.10) or pixels of the original image (older notes).
  const fx = (v: number) => (sx ? v * sx : v * w);
  const fy = (v: number) => (sy ? v * sy : v * h);
  ctx.beginPath();
  if (s.kind === 'polygon' && s.points?.length) {
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(fx(x), fy(y)) : ctx.moveTo(fx(x), fy(y))));
    ctx.closePath();
  } else if (s.kind === 'ellipse') {
    ctx.ellipse(fx(s.left + s.width / 2), fy(s.top + s.height / 2), Math.abs(fx(s.width / 2)), Math.abs(fy(s.height / 2)), 0, 0, Math.PI * 2);
  } else {
    ctx.rect(fx(s.left), fy(s.top), fx(s.width), fy(s.height));
  }
}

/** Front: the asked shape(s) covered in marker yellow (others grey when „hide all“). Back: asked area outlined. */
export async function renderOcclusion(spec: OcclusionSpec, bytes: Uint8Array): Promise<{ front: Uint8Array; back: Uint8Array; type: string }> {
  const bitmap = await bitmapOf(bytes, mimeFor(spec.image));
  const pixels = spec.shapes.some((s) => [s.left, s.top, s.width, s.height].some((v) => Math.abs(v) > 1.5));
  const draw = async (side: 'front' | 'back') => {
    const { canvas, ctx, scale } = canvasFor(bitmap);
    const w = canvas.width;
    const h = canvas.height;
    const sx = pixels ? scale : 0;
    const sy = pixels ? scale : 0;
    const line = Math.max(2, Math.round(Math.max(w, h) / 400));
    ctx.lineWidth = line;
    for (const s of spec.shapes) {
      const asked = s.ordinal === spec.ordinal;
      if (!asked && !s.occludeInactive) continue;
      path(ctx, s, w, h, sx, sy);
      if (asked && side === 'back') {
        ctx.strokeStyle = REVEAL_EDGE;
        ctx.lineWidth = line * 2;
        ctx.stroke();
        ctx.lineWidth = line;
      } else {
        ctx.fillStyle = asked ? ASKED_FILL : OTHER_FILL;
        ctx.strokeStyle = asked ? ASKED_EDGE : OTHER_EDGE;
        ctx.fill();
        ctx.stroke();
      }
    }
    const blob = await toBlob(canvas, false);
    if (!blob) throw new Error('Bild konnte nicht gezeichnet werden');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type };
  };
  try {
    const front = await draw('front');
    const back = await draw('back');
    return { front: front.bytes, back: back.bytes, type: front.type };
  } finally {
    bitmap.close();
  }
}

/** Own picture with hidden areas: one card per area, drawn exactly like the ones from Anki. */
export async function occlusionCards(
  picture: MediaRow,
  areas: ReadonlyArray<{ left: number; top: number; width: number; height: number }>,
  title: string,
): Promise<{ cards: Array<{ front: string; back: string }>; media: MediaRow[] }> {
  const shapes = areas.map((a, i): OcclusionShape => ({ ...a, ordinal: i + 1, kind: 'rect', occludeInactive: true }));
  const media: MediaRow[] = [];
  const cards: Array<{ front: string; back: string }> = [];
  for (const { ordinal } of shapes) {
    const base = `io-${contentHash(JSON.stringify([picture.name, ordinal, shapes]))}`;
    const spec: OcclusionSpec = { image: picture.name, ordinal, shapes, frontName: `${base}-q.webp`, backName: `${base}-a.webp` };
    const r = await renderOcclusion(spec, picture.bytes);
    media.push({ name: spec.frontName, type: r.type, bytes: r.front }, { name: spec.backName, type: r.type, bytes: r.back });
    cards.push({ front: [title.trim(), imageRef(spec.frontName)].filter(Boolean).join('\n\n'), back: imageRef(spec.backName) });
  }
  return { cards, media };
}
