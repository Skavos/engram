import { createEmptyCard, State, type Grade } from 'ts-fsrs';
import { rate } from './scheduler';
import { DAY_MS } from './time';
import type { FsrsCard, FsrsReviewLog, Weight } from './types';

/**
 * Anki → Recall conversion (pure: no database, no DOM).
 * The file layer (src/anki) reads .apkg/.colpkg/.txt into an AnkiCollection; this module turns
 * it into cards with their memory state, review history and referenced media.
 */

export type AnkiModelKind = 'standard' | 'cloze' | 'occlusion';

export interface AnkiModel {
  id: number;
  name: string;
  kind: AnkiModelKind;
  fields: string[];
  /** Card templates by ord (standard note types only). */
  templates: Array<{ qfmt: string; afmt: string }>;
}

export interface AnkiNote {
  id: number;
  guid: string;
  mid: number;
  fields: string[];
  tags: string[];
}

export interface AnkiCard {
  id: number;
  nid: number;
  did: number;
  ord: number;
  /** 0 new, 1 learning, 2 review, 3 relearning */
  type: number;
  /** -1 suspended, -2/-3 buried, 0 new, 1 learning (due = epoch s), 2 review, 3 day-learning (due = day), 4 preview */
  queue: number;
  due: number;
  ivl: number;
  reps: number;
  lapses: number;
  /** Original due/deck while the card sits in a filtered deck. */
  odue: number;
  odid: number;
  /** JSON with the FSRS memory state: {"s": stability, "d": difficulty, "lrt": last review (s)} */
  data: string;
}

export interface AnkiRevlog {
  /** Review time in ms since epoch. */
  id: number;
  cid: number;
  /** 1–4; 0 = manual entry */
  ease: number;
  ivl: number;
  /** Answer time in ms. */
  time: number;
  /** 0 learn, 1 review, 2 relearn, 3 filtered, 4 manual, 5 rescheduled */
  type: number;
}

export interface AnkiCollection {
  /** Collection creation (start of day 0), seconds since epoch. */
  crt: number;
  models: Map<number, AnkiModel>;
  /** Deck id → full name with `::` between levels. */
  decks: Map<number, string>;
  notes: AnkiNote[];
  cards: AnkiCard[];
  revlog: AnkiRevlog[];
  /** FSRS parameters of the preset most cards use (as stored, not yet validated). */
  params?: number[];
  /** False for plain-text exports: no progress, no media. */
  hasScheduling: boolean;
}

/** Review log as Recall stores it, minus the ids filled in on save. */
export type ImportedLog = FsrsReviewLog & { durationMs?: number };

export interface OcclusionShape {
  ordinal: number;
  kind: 'rect' | 'ellipse' | 'polygon';
  /** Fractions of the image size (0–1); older notes may carry pixels (> 1). */
  left: number;
  top: number;
  width: number;
  height: number;
  points?: Array<[number, number]>;
  /** „Hide all, guess one“: also covered while another shape is asked. */
  occludeInactive: boolean;
}

export interface OcclusionSpec {
  image: string;
  ordinal: number;
  shapes: OcclusionShape[];
  frontName: string;
  backName: string;
}

export interface ImportedCard {
  /** `guid#ord` – recognises the card on a second import. */
  key: string;
  deckName: string;
  front: string;
  back: string;
  explanation?: string;
  topic?: string;
  weight: Weight;
  suspended: boolean;
  createdAt: Date;
  fsrs: FsrsCard;
  /** Whether the card brings progress from Anki (not new). */
  studied: boolean;
  logs: ImportedLog[];
  /** Media names the texts reference (originals; generated occlusion images not included). */
  media: string[];
  occlusion?: OcclusionSpec;
}

export interface Conversion {
  cards: ImportedCard[];
  /** Top-level deck names in first-seen order. */
  decks: string[];
  skipped: number;
}

/* ---------------------------------------------------------------- HTML → Markdown */

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  shy: '',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  laquo: '«',
  raquo: '»',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  euro: '€',
  middot: '·',
  times: '×',
  divide: '÷',
  plusmn: '±',
  deg: '°',
  rarr: '→',
  larr: '←',
  harr: '↔',
  rArr: '⇒',
  hArr: '⇔',
  le: '≤',
  ge: '≥',
  ne: '≠',
  asymp: '≈',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[e] ?? all;
  });
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

/** `**x**` around trimmed content, keeping the outer spaces outside the markers. */
function wrap(marker: string, inner: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  return m[2] ? `${m[1]}${marker}${m[2]}${marker}${m[3]}` : inner;
}

function tableToMarkdown(table: string): string {
  const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) =>
    [...r[1]!.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
      htmlToMarkdown(c[1]!).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|') || ' ',
    ),
  );
  const width = Math.max(0, ...rows.map((r) => r.length));
  if (!width) return '';
  const line = (cells: string[]) => `| ${[...cells, ...Array(width - cells.length).fill(' ')].join(' | ')} |`;
  return [line(rows[0]!), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n');
}

/** Anki field HTML → the Markdown/LaTeX the cards use. Styles are dropped on purpose. */
export function htmlToMarkdown(html: string): string {
  let s = html.replace(/\r\n?/g, '\n').replace(/\n/g, ' ');
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/\[sound:[^\]]*\]/g, '');
  // MathJax and Anki's LaTeX tags → $…$ / $$…$$
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_a, m: string) => `$${m.trim()}$`);
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_a, m: string) => `$$${m.trim()}$$`);
  s = s.replace(/\[\$\$\]([\s\S]*?)\[\/\$\$\]/g, (_a, m: string) => `$$${m.trim()}$$`);
  s = s.replace(/\[\$\]([\s\S]*?)\[\/\$\]/g, (_a, m: string) => `$${m.trim()}$`);
  s = s.replace(/\[latex\]([\s\S]*?)\[\/latex\]/gi, (_a, m: string) => `$$${m.trim()}$$`);
  // Line structure like a browser: neighbouring blocks (\u0002) share one break, <br> is a break of
  // its own, and a trailing <br> inside a block adds nothing. \u0003 forces a blank line.
  s = s.replace(/<table\b[\s\S]*?<\/table>/gi, (t) => `\u0003${tableToMarkdown(t)}\u0003`);
  // Images become placeholders first – `![](<name>)` would otherwise look like a tag below.
  const images: string[] = [];
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = attr(tag, 'src');
    if (!src) return '';
    images.push(`![](<${decodeEntities(src).replace(/[<>]/g, '')}>)`);
    return `\u0002\u0001${images.length - 1}\u0001\u0002`;
  });
  s = s.replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_a, _t, inner: string) => wrap('**', inner));
  s = s.replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_a, _t, inner: string) => wrap('*', inner));
  // A list needs a blank line after it, or the next text would join its last item.
  s = s.replace(/<li\b[^>]*>/gi, '\u0002- ').replace(/<\/li>/gi, '');
  s = s.replace(/<\/?(ul|ol)\b[^>]*>/gi, '\u0003');
  s = s.replace(/<hr\b[^>]*>/gi, '\u0003');
  s = s.replace(/<br\s*\/?>/gi, '\u0004');
  s = s.replace(/<\/?(div|p|h[1-6]|blockquote|section|article|header|footer|pre)\b[^>]*>/gi, '\u0002');
  s = s.replace(/<[^>]+>/g, '');
  s = s
    .replace(/\u0002\s*\u0004\s*(?=\u0002)/g, '\u0003') // <div><br></div>: an empty line
    .replace(/\u0004[ \t]*(?=[\u0002\u0003])/g, '')
    .replace(/[ \t\u0002]*\u0003[ \t\u0002\u0003]*/g, '\n\n')
    .replace(/[ \t]*\u0002[ \t\u0002]*/g, '\n')
    .replace(/\u0004/g, '\n');
  s = decodeEntities(s).replace(/\u0001(\d+)\u0001/g, (_a, i: string) => images[Number(i)] ?? '');
  const out: string[] = [];
  for (const line of s.split('\n')) {
    const l = line.replace(/[ \t\u00a0]+/g, ' ').trim();
    if (l === '' && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(l);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n');
}

/** Media names a Markdown text references (`![](<name>)` / `![](name)`). */
export function mediaRefs(md: string): string[] {
  const names = new Set<string>();
  for (const m of md.matchAll(/!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))\)/g)) {
    const n = (m[1] ?? m[2])!;
    if (!/^(https?:|data:)/i.test(n)) names.add(n);
  }
  return [...names];
}

/**
 * A small grey heading at the start of a field (common in shared/improved note types,
 * e.g. „Einführung · Wurzeln“) – becomes the card's topic instead of question text.
 */
export function splitTopic(html: string): { topic?: string; html: string } {
  const re = /<div\b[^>]*style\s*=\s*"[^"]*font-size:\s*(?:[0-9]|1[0-4])(?:\.\d+)?px[^"]*"[^>]*>([^<]{1,100})<\/div>/i;
  const m = re.exec(html);
  if (!m) return { html };
  const before = html.slice(0, m.index).replace(/<[^>]*>/g, '').trim();
  if (before) return { html };
  const topic = decodeEntities(m[1]!).replace(/\s+/g, ' ').trim();
  return topic ? { topic, html: html.slice(0, m.index) + html.slice(m.index + m[0].length) } : { html };
}

/* ---------------------------------------------------------------- Cloze */

const CLOZE = /\{\{c(\d+)::([\s\S]*?)(?:::([^}]*?))?\}\}/g;

export function clozeNumbers(text: string): number[] {
  return [...new Set([...text.matchAll(CLOZE)].map((m) => Number(m[1])))].sort((a, b) => a - b);
}

/** Front with the asked gap(s) marked, back with just the answer(s) – the question stays visible above it. */
export function clozeSides(html: string, n: number): { front: string; back: string } {
  const answers: string[] = [];
  const front = html.replace(CLOZE, (_a, num: string, ans: string, hint?: string) => {
    if (Number(num) !== n) return ans;
    answers.push(ans);
    return `<b>[${hint?.trim() || '…'}]</b>`;
  });
  return { front, back: answers.join(' · ') };
}

/* ---------------------------------------------------------------- Image occlusion */

export function parseOcclusions(text: string): OcclusionShape[] {
  const out: OcclusionShape[] = [];
  for (const m of text.matchAll(/\{\{c(\d+)::image-occlusion:(\w+):([^}]*)\}\}/g)) {
    const kind = m[2]!.toLowerCase();
    if (kind !== 'rect' && kind !== 'ellipse' && kind !== 'polygon') continue;
    const props: Record<string, string> = {};
    for (const part of m[3]!.split(':')) {
      const eq = part.indexOf('=');
      if (eq > 0) props[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
    const num = (k: string) => Number(props[k] ?? 0) || 0;
    const shape: OcclusionShape = {
      ordinal: Number(m[1]),
      kind,
      left: num('left'),
      top: num('top'),
      width: num('width'),
      height: num('height'),
      occludeInactive: props.oi === '1',
    };
    if (kind === 'ellipse') {
      shape.width = num('rx') * 2 || shape.width;
      shape.height = num('ry') * 2 || shape.height;
    }
    if (kind === 'polygon') {
      shape.points = (props.points ?? '')
        .split(/\s+/)
        .map((p) => p.split(',').map(Number) as [number, number])
        .filter((p) => p.length === 2 && p.every(Number.isFinite));
      if (!shape.points.length) continue;
      const xs = shape.points.map((p) => p[0]);
      const ys = shape.points.map((p) => p[1]);
      shape.left = Math.min(...xs);
      shape.top = Math.min(...ys);
      shape.width = Math.max(...xs) - shape.left;
      shape.height = Math.max(...ys) - shape.top;
    }
    out.push(shape);
  }
  return out;
}

/* ---------------------------------------------------------------- Templates */

const SPECIAL_REFS = new Set(['FrontSide', 'Tags', 'Deck', 'Subdeck', 'Card', 'CardFlag', 'Type', 'CardID']);

/** Field names a template shows, in order (filters like `text:` dropped; `type:` refs flagged). */
export function templateRefs(tpl: string): Array<{ name: string; typed: boolean }> {
  const out: Array<{ name: string; typed: boolean }> = [];
  for (const m of tpl.matchAll(/\{\{([^#^/!{}][^{}]*)\}\}/g)) {
    const raw = m[1]!.trim();
    const parts = raw.split(':');
    const name = parts[parts.length - 1]!.trim();
    if (!name || SPECIAL_REFS.has(name)) continue;
    const typed = parts.slice(0, -1).some((p) => p.trim() === 'type');
    if (!out.some((o) => o.name === name)) out.push({ name, typed });
  }
  return out;
}

/* ---------------------------------------------------------------- Scheduling */

interface Memory {
  s?: number;
  d?: number;
  lrt?: number;
}

function parseMemory(data: string): Memory {
  if (!data) return {};
  try {
    const j = JSON.parse(data) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    return { s: num(j.s), d: num(j.d), lrt: num(j.lrt) };
  } catch {
    return {};
  }
}

const RATED = (l: AnkiRevlog) => l.ease >= 1 && l.ease <= 4 && l.type <= 3;

/** Anki revlog → Recall review logs (state = state before the review, as ts-fsrs logs it). */
export function convertRevlog(logs: AnkiRevlog[]): ImportedLog[] {
  const rated = logs.filter(RATED).sort((a, b) => a.id - b.id);
  const out: ImportedLog[] = [];
  let prev: number | undefined;
  let prevElapsed = 0;
  rated.forEach((l, i) => {
    const review = new Date(l.id);
    const elapsed = prev === undefined ? 0 : Math.max(0, Math.floor((l.id - prev) / DAY_MS));
    const state =
      i === 0 && l.type === 0 ? State.New : l.type === 0 ? State.Learning : l.type === 2 ? State.Relearning : State.Review;
    out.push({
      rating: l.ease as Grade,
      state,
      due: review,
      stability: 0,
      difficulty: 0,
      elapsed_days: elapsed,
      last_elapsed_days: prevElapsed,
      scheduled_days: Math.max(0, l.ivl),
      learning_steps: 0,
      review,
      durationMs: Math.max(0, l.time),
    });
    prev = l.id;
    prevElapsed = elapsed;
  });
  return out;
}

/** Replays the own history through ts-fsrs – used when Anki stored no FSRS memory state. */
function replay(logs: AnkiRevlog[]): FsrsCard | undefined {
  const rated = logs.filter(RATED).sort((a, b) => a.id - b.id);
  if (!rated.length) return undefined;
  let card = createEmptyCard(new Date(rated[0]!.id));
  for (const l of rated) card = rate(card, l.ease as Grade, new Date(l.id)).card;
  return card;
}

/**
 * Anki card → ts-fsrs card. Keeps Anki's due date and memory state (stability/difficulty as
 * Anki's FSRS computed them); without a stored state the history is replayed through ts-fsrs.
 */
export function convertScheduling(card: AnkiCard, logs: AnkiRevlog[], crt: number, createdAt: Date, now: Date): FsrsCard {
  if (card.type === 0 || card.type > 3) return createEmptyCard(createdAt);
  const mem = parseMemory(card.data);
  const realDue = card.odid ? card.odue : card.due;
  const intraday = card.queue === 1 || realDue > 1_000_000_000;
  let due = intraday ? new Date(realDue * 1000) : new Date(crt * 1000 + realDue * DAY_MS);
  if (Number.isNaN(due.getTime())) due = now;

  const rated = logs.filter(RATED);
  const lastLog = rated.length ? Math.max(...rated.map((l) => l.id)) : undefined;
  let lastReview = mem.lrt ? new Date(mem.lrt * 1000) : lastLog !== undefined ? new Date(lastLog) : undefined;
  if (!lastReview) lastReview = new Date(Math.min(now.getTime(), due.getTime() - Math.max(0, card.ivl) * DAY_MS));

  let stability = mem.s;
  let difficulty = mem.d;
  if (stability === undefined || difficulty === undefined || stability <= 0) {
    const replayed = replay(logs);
    stability = replayed?.stability ?? Math.max(0.5, card.ivl);
    difficulty = replayed?.difficulty ?? 5;
  }
  const state = card.type === 1 ? State.Learning : card.type === 3 ? State.Relearning : State.Review;
  return {
    due,
    stability,
    difficulty: Math.min(10, Math.max(1, difficulty)),
    elapsed_days: 0,
    scheduled_days: state === State.Review ? Math.max(0, card.ivl) : 0,
    learning_steps: 0,
    reps: Math.max(card.reps, rated.length, 1),
    lapses: card.lapses,
    state,
    last_review: lastReview,
  };
}

/* ---------------------------------------------------------------- Whole collection */

/** Tag `Klausurfrage` (any level, any case) → very important; everything else normal. */
export function weightFromTags(tags: string[]): Weight {
  return tags.some((t) => t.split('::').some((seg) => /^klausur(frage|relevant)?$/i.test(seg))) ? 3 : 1;
}

function splitDeck(name: string): { top: string; sub?: string } {
  const parts = name.split('::').map((p) => p.trim()).filter(Boolean);
  // Anki's built-in deck is stored as „Default“; the German Anki shows it as „Standard“.
  if (parts[0] === 'Default') parts[0] = 'Standard';
  return { top: parts[0] ?? 'Anki', sub: parts.length > 1 ? parts.slice(1).join(' · ') : undefined };
}

function fieldByName(model: AnkiModel, note: AnkiNote, name: string, fallback: number): string {
  const i = model.fields.findIndex((f) => f.toLowerCase() === name.toLowerCase());
  return note.fields[i >= 0 ? i : fallback] ?? '';
}

function joinExtras(parts: string[]): string | undefined {
  const md = parts.map(htmlToMarkdown).filter(Boolean);
  return md.length ? md.join('\n\n') : undefined;
}

/** Short, stable fingerprint (cyrb53) – to notice changed content, not for security. */
export function contentHash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** What an Anki card says – kept with the imported card to tell Anki's edits from own ones. */
export function ankiTextHash(c: { front: string; back: string; explanation?: string }): string {
  return contentHash(JSON.stringify([c.front, c.back, c.explanation ?? '']));
}

interface Sides {
  front: string;
  back: string;
  explanation?: string;
  topic?: string;
  occlusion?: OcclusionSpec;
}

function sidesFor(model: AnkiModel, note: AnkiNote, ord: number): Sides | null {
  if (model.kind === 'occlusion') {
    const shapes = parseOcclusions(fieldByName(model, note, 'Occlusion', 0));
    const image = mediaRefs(htmlToMarkdown(fieldByName(model, note, 'Image', 1)))[0];
    if (!image || !shapes.some((s) => s.ordinal === ord + 1)) return null;
    // Named by content: the same picture from any export, a new name once the areas change.
    const base = `io-${contentHash(JSON.stringify([image, ord + 1, shapes]))}`;
    const header = htmlToMarkdown(fieldByName(model, note, 'Header', 2));
    const frontName = `${base}-q.webp`;
    const backName = `${base}-a.webp`;
    return {
      front: `${header ? `${header}\n\n` : ''}![](<${frontName}>)`,
      back: `![](<${backName}>)`,
      explanation: joinExtras([fieldByName(model, note, 'Back Extra', 3), fieldByName(model, note, 'Comments', 4)]),
      occlusion: { image, ordinal: ord + 1, shapes, frontName, backName },
    };
  }
  if (model.kind === 'cloze') {
    const textIdx = Math.max(0, note.fields.findIndex((f) => /\{\{c\d+::/.test(f)));
    const { topic, html } = splitTopic(note.fields[textIdx] ?? '');
    if (!clozeNumbers(html).includes(ord + 1)) return null;
    const { front, back } = clozeSides(html, ord + 1);
    return {
      front: htmlToMarkdown(front),
      back: htmlToMarkdown(back),
      explanation: joinExtras(note.fields.filter((_f, i) => i !== textIdx)),
      topic,
    };
  }
  const tpl = model.templates[ord] ?? model.templates[0];
  const idx = (name: string) => model.fields.findIndex((f) => f === name);
  let frontIdx: number[] = [];
  let backIdx: number[] = [];
  if (tpl) {
    const q = templateRefs(tpl.qfmt).filter((r) => !r.typed).map((r) => idx(r.name)).filter((i) => i >= 0);
    const a = templateRefs(tpl.afmt);
    const aPlain = a.filter((r) => !r.typed).map((r) => idx(r.name)).filter((i) => i >= 0 && !q.includes(i));
    const aTyped = a.filter((r) => r.typed).map((r) => idx(r.name)).filter((i) => i >= 0 && !q.includes(i));
    frontIdx = q;
    backIdx = aPlain.length ? aPlain : aTyped;
  }
  if (!frontIdx.length) frontIdx = [0];
  if (!backIdx.length) backIdx = note.fields.length > 1 ? [frontIdx[0] === 1 ? 0 : 1] : [];
  const frontHtml = frontIdx.map((i) => note.fields[i] ?? '').filter((f) => f.trim()).join('<br><br>');
  const { topic, html } = splitTopic(frontHtml);
  const front = htmlToMarkdown(html);
  if (!front) return null;
  const [first, ...rest] = backIdx;
  return {
    front,
    back: first === undefined ? '' : htmlToMarkdown(note.fields[first] ?? ''),
    explanation: joinExtras(rest.map((i) => note.fields[i] ?? '')),
    topic,
  };
}

export function convertCollection(col: AnkiCollection, now: Date): Conversion {
  const notes = new Map(col.notes.map((n) => [n.id, n]));
  const logsByCard = new Map<number, AnkiRevlog[]>();
  for (const l of col.revlog) {
    const list = logsByCard.get(l.cid);
    if (list) list.push(l);
    else logsByCard.set(l.cid, [l]);
  }
  const decks: string[] = [];
  const cards: ImportedCard[] = [];
  let skipped = 0;
  const sorted = [...col.cards].sort((a, b) => a.nid - b.nid || a.ord - b.ord);
  for (const c of sorted) {
    const note = notes.get(c.nid);
    const model = note && col.models.get(note.mid);
    const sides = note && model ? sidesFor(model, note, c.ord) : null;
    if (!note || !sides) {
      skipped++;
      continue;
    }
    const deck = splitDeck(col.decks.get(c.odid || c.did) ?? 'Anki');
    if (!decks.includes(deck.top)) decks.push(deck.top);
    const createdAt = new Date(note.id + c.ord);
    const logs = logsByCard.get(c.id) ?? [];
    const fsrs = convertScheduling(c, logs, col.crt, createdAt, now);
    cards.push({
      key: `${note.guid}#${c.ord}`,
      deckName: deck.top,
      front: sides.front,
      back: sides.back,
      explanation: sides.explanation,
      topic: sides.topic ?? deck.sub,
      weight: weightFromTags(note.tags),
      suspended: c.queue === -1,
      createdAt,
      fsrs,
      studied: fsrs.state !== State.New,
      logs: convertRevlog(logs),
      media: [...new Set([sides.front, sides.back, sides.explanation ?? ''].flatMap(mediaRefs))].filter(
        (n) => n !== sides.occlusion?.frontName && n !== sides.occlusion?.backName,
      ),
      occlusion: sides.occlusion,
    });
  }
  return { cards, decks, skipped };
}

/* ---------------------------------------------------------------- Plain-text export */

/** Splits Anki's text export (tab/semicolon/comma, quotes with "" escapes, quoted newlines). */
function splitRows(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atStart = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (ch === sep) {
      row.push(cell);
      cell = '';
      atStart = true;
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
      atStart = true;
    } else {
      cell += ch;
      atStart = false;
    }
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

const SEPARATORS: Record<string, string> = { tab: '\t', semicolon: ';', comma: ',', space: ' ', pipe: '|', colon: ':' };

/** Anki's „Notizen als einfache Textdatei“ → collection without progress (all cards new). */
export function parseAnkiText(text: string, now: Date): AnkiCollection {
  const header: Record<string, string> = {};
  const body: string[] = [];
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = body.length === 0 ? /^#([\w ]+):(.*)$/.exec(line) : null;
    if (m) header[m[1]!.trim().toLowerCase()] = m[2]!.trim();
    else body.push(line);
  }
  const sepName = (header.separator ?? 'tab').toLowerCase();
  const sep = SEPARATORS[sepName] ?? (header.separator?.length === 1 ? header.separator : '\t');
  const col = (k: string) => (header[`${k} column`] ? Number(header[`${k} column`]) - 1 : -1);
  const guidCol = col('guid');
  const typeCol = col('notetype');
  const deckCol = col('deck');
  const tagsCol = col('tags');
  const meta = new Set([guidCol, typeCol, deckCol, tagsCol].filter((i) => i >= 0));
  const isHtml = (header.html ?? 'false').toLowerCase() === 'true';

  const models = new Map<number, AnkiModel>();
  const decks = new Map<number, string>();
  const notes: AnkiNote[] = [];
  const cards: AnkiCard[] = [];
  const deckIds = new Map<string, number>();
  const modelIds = new Map<string, number>();
  const base = now.getTime() - 1_000_000;

  splitRows(body.join('\n'), sep).forEach((row, i) => {
    let fields = row.filter((_c, j) => !meta.has(j));
    if (!isHtml) fields = fields.map((f) => f.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'));
    while (fields.length > 1 && !fields[fields.length - 1]!.trim()) fields.pop();
    if (!fields.some((f) => f.trim())) return;
    const joined = fields.join('\n');
    const kind: AnkiModelKind = /image-occlusion:/.test(joined) ? 'occlusion' : clozeNumbers(joined).length ? 'cloze' : 'standard';
    const typeName = `${typeCol >= 0 ? row[typeCol] ?? '' : ''}|${kind}|${fields.length}`;
    let mid = modelIds.get(typeName);
    if (mid === undefined) {
      mid = modelIds.size + 1;
      modelIds.set(typeName, mid);
      const names =
        kind === 'occlusion'
          ? ['Occlusion', 'Image', 'Header', 'Back Extra', 'Comments']
          : fields.map((_f, j) => (j === 0 ? 'Front' : j === 1 ? 'Back' : `Extra ${j}`));
      models.set(mid, {
        id: mid,
        name: typeName,
        kind,
        fields: names,
        templates: [{ qfmt: '{{Front}}', afmt: `{{FrontSide}}<hr id=answer>${names.slice(1).map((n) => `{{${n}}}`).join('')}` }],
      });
    }
    const deckName = (deckCol >= 0 ? row[deckCol] : '')?.trim() || 'Anki';
    let did = deckIds.get(deckName);
    if (did === undefined) {
      did = deckIds.size + 1;
      deckIds.set(deckName, did);
      decks.set(did, deckName);
    }
    const nid = base + i * 10;
    notes.push({
      id: nid,
      guid: (guidCol >= 0 ? row[guidCol] : '') || `txt-${i}`,
      mid,
      fields,
      tags: (tagsCol >= 0 ? row[tagsCol] ?? '' : '').split(/\s+/).filter(Boolean),
    });
    const ords =
      kind === 'occlusion'
        ? [...new Set(parseOcclusions(fields[0] ?? '').map((s) => s.ordinal))].map((n) => n - 1)
        : kind === 'cloze'
          ? clozeNumbers(joined).map((n) => n - 1)
          : [0];
    for (const ord of ords) {
      cards.push({ id: nid + ord, nid, did, ord, type: 0, queue: 0, due: 0, ivl: 0, reps: 0, lapses: 0, odue: 0, odid: 0, data: '' });
    }
  });
  return { crt: Math.floor(now.getTime() / 1000), models, decks, notes, cards, revlog: [], hasScheduling: false };
}
