import { unzipSync } from 'fflate';
import { decompress } from 'fzstd';
import type { Database, SqlJsStatic, SqlValue } from 'sql.js';
import { parseAnkiText, type AnkiCard, type AnkiCollection, type AnkiModel, type AnkiNote, type AnkiRevlog } from '../core/anki';
import { packedFloats, pbBytes, pbNumber, pbString, tryReadMessage } from '../core/protobuf';

/**
 * Reads what Anki exports – .apkg (deck package), .colpkg (collection package), old and new
 * format – and Anki's plain-text notes. Everything stays on the device.
 */

export type AnkiFileKind = 'package' | 'text';

export interface AnkiFile {
  kind: AnkiFileKind;
  collection: AnkiCollection;
  /** Media by the name the notes use. */
  media: Map<string, Uint8Array>;
}

export class AnkiReadError extends Error {}

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function maybeZstd(b: Uint8Array): Uint8Array {
  return ZSTD_MAGIC.every((x, i) => b[i] === x) ? decompress(b) : b;
}

const utf8 = new TextDecoder();

export async function readAnkiFile(bytes: Uint8Array, loadSql: () => Promise<SqlJsStatic>, now = new Date()): Promise<AnkiFile> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) {
    const text = utf8.decode(bytes);
    if (!/\t|;/.test(text.slice(0, 5000))) {
      throw new AnkiReadError('Das ist keine Anki-Datei. Exportiere in Anki als „Anki-Stapelpaket (.apkg)“.');
    }
    return { kind: 'text', collection: parseAnkiText(text, now), media: new Map() };
  }

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new AnkiReadError('Die Datei ließ sich nicht entpacken. Ist der Download vollständig?');
  }
  const raw = files['collection.anki21b'] ?? files['collection.anki21'] ?? files['collection.anki2'];
  if (!raw) throw new AnkiReadError('In der Datei steckt keine Anki-Sammlung.');

  const SQL = await loadSql();
  const db = openPatched(SQL, maybeZstd(raw));
  try {
    const collection = readCollection(db);
    return { kind: 'package', collection, media: readMedia(files) };
  } finally {
    db.close();
  }
}

/**
 * Anki declares text columns with its own `unicase` collation, which SQLite outside Anki does not
 * know. Dropping it from the schema (read-only copy in memory) makes the tables readable.
 */
function openPatched(SQL: SqlJsStatic, data: Uint8Array): Database {
  const first = new SQL.Database(data);
  try {
    first.exec(
      "PRAGMA writable_schema=ON; UPDATE sqlite_master SET sql=replace(sql,' COLLATE unicase','') WHERE sql LIKE '%unicase%'; PRAGMA writable_schema=OFF;",
    );
    return new SQL.Database(first.export());
  } finally {
    first.close();
  }
}

function rows(db: Database, sql: string): SqlValue[][] {
  const r = db.exec(sql)[0];
  return r ? r.values : [];
}

function hasTable(db: Database, name: string): boolean {
  return rows(db, `SELECT 1 FROM sqlite_master WHERE type='table' AND name='${name}'`).length > 0;
}

const num = (v: SqlValue): number => (typeof v === 'number' ? v : Number(v ?? 0));
const str = (v: SqlValue): string => (typeof v === 'string' ? v : v instanceof Uint8Array ? utf8.decode(v) : String(v ?? ''));
const blob = (v: SqlValue): Uint8Array => (v instanceof Uint8Array ? v : new Uint8Array());

function readCollection(db: Database): AnkiCollection {
  const crt = num(rows(db, 'SELECT crt FROM col')[0]?.[0] ?? 0);
  const notes: AnkiNote[] = rows(db, 'SELECT id, guid, mid, flds, tags FROM notes').map((r) => ({
    id: num(r[0]!),
    guid: str(r[1]!),
    mid: num(r[2]!),
    fields: str(r[3]!).split('\x1f'),
    tags: str(r[4]!).split(/\s+/).filter(Boolean),
  }));
  const cards: AnkiCard[] = rows(db, 'SELECT id, nid, did, ord, type, queue, due, ivl, reps, lapses, odue, odid, data FROM cards').map(
    (r) => ({
      id: num(r[0]!),
      nid: num(r[1]!),
      did: num(r[2]!),
      ord: num(r[3]!),
      type: num(r[4]!),
      queue: num(r[5]!),
      due: num(r[6]!),
      ivl: num(r[7]!),
      reps: num(r[8]!),
      lapses: num(r[9]!),
      odue: num(r[10]!),
      odid: num(r[11]!),
      data: str(r[12]!),
    }),
  );
  const revlog: AnkiRevlog[] = rows(db, 'SELECT id, cid, ease, ivl, time, type FROM revlog').map((r) => ({
    id: num(r[0]!),
    cid: num(r[1]!),
    ease: num(r[2]!),
    ivl: num(r[3]!),
    time: num(r[4]!),
    type: num(r[5]!),
  }));

  const modern = hasTable(db, 'notetypes');
  const { models, decks, deckConf, params } = modern ? readModern(db) : readLegacy(db);

  // Image occlusion note types created before Anki tagged them as such: recognise by content.
  for (const m of models.values()) {
    if (m.kind === 'cloze' && notes.some((n) => n.mid === m.id && /image-occlusion:/.test(n.fields[0] ?? ''))) m.kind = 'occlusion';
  }

  // FSRS parameters of the preset that most cards use.
  const votes = new Map<number, number>();
  for (const c of cards) {
    const conf = deckConf.get(c.odid || c.did);
    if (conf !== undefined && params.has(conf)) votes.set(conf, (votes.get(conf) ?? 0) + 1);
  }
  const best = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? [...params.keys()][0];

  return {
    crt,
    models,
    decks,
    notes,
    cards,
    revlog,
    params: best !== undefined ? params.get(best) : undefined,
    hasScheduling: revlog.length > 0 || cards.some((c) => c.type > 0),
  };
}

interface Meta {
  models: Map<number, AnkiModel>;
  decks: Map<number, string>;
  deckConf: Map<number, number>;
  params: Map<number, number[]>;
}

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** Anki ≥ 2.1.50 (schema 18): note types, decks and presets as protobuf blobs. */
function readModern(db: Database): Meta {
  const fields = new Map<number, string[]>();
  for (const r of rows(db, 'SELECT ntid, ord, name FROM fields ORDER BY ntid, ord')) {
    const list = fields.get(num(r[0]!)) ?? [];
    list[num(r[1]!)] = str(r[2]!);
    fields.set(num(r[0]!), list);
  }
  const templates = new Map<number, Array<{ qfmt: string; afmt: string }>>();
  for (const r of rows(db, 'SELECT ntid, ord, config FROM templates ORDER BY ntid, ord')) {
    const cfg = tryReadMessage(blob(r[2]!));
    const list = templates.get(num(r[0]!)) ?? [];
    list[num(r[1]!)] = { qfmt: pbString(cfg, 1) ?? '', afmt: pbString(cfg, 2) ?? '' };
    templates.set(num(r[0]!), list);
  }
  const models = new Map<number, AnkiModel>();
  for (const r of rows(db, 'SELECT id, name, config FROM notetypes')) {
    const id = num(r[0]!);
    const cfg = tryReadMessage(blob(r[2]!));
    const cloze = pbNumber(cfg, 1) === 1;
    const occlusion = pbNumber(cfg, 9) === 6; // original stock kind: image occlusion
    models.set(id, {
      id,
      name: str(r[1]!),
      kind: occlusion ? 'occlusion' : cloze ? 'cloze' : 'standard',
      fields: fields.get(id) ?? [],
      templates: templates.get(id) ?? [],
    });
  }

  const decks = new Map<number, string>();
  const deckConf = new Map<number, number>();
  for (const r of rows(db, 'SELECT id, name, kind FROM decks')) {
    const id = num(r[0]!);
    decks.set(id, str(r[1]!).replace(/\x1f/g, '::'));
    const normal = pbBytes(tryReadMessage(blob(r[2]!)), 1);
    const conf = normal ? pbNumber(tryReadMessage(normal), 1) : undefined;
    if (conf !== undefined) deckConf.set(id, conf);
  }

  // DeckConfig.Config: fsrs_params_6 = 6 (21 floats), fsrs_params_5 = 5 (19), fsrs_params_4 = 3 (17).
  const params = new Map<number, number[]>();
  if (hasTable(db, 'deck_config')) {
    for (const r of rows(db, 'SELECT id, config FROM deck_config')) {
      const cfg = tryReadMessage(blob(r[1]!));
      for (const [field, count] of [
        [6, 21],
        [5, 19],
        [3, 17],
      ] as const) {
        const b = cfg.filter((m) => m.field === field && m.wire === 2).map((m) => (m.wire === 2 ? m.bytes : new Uint8Array()))[0];
        if (b && b.length === count * 4) {
          params.set(num(r[0]!), packedFloats(b).map(round4));
          break;
        }
      }
    }
  }
  return { models, decks, deckConf, params };
}

interface LegacyModel {
  id: number | string;
  name: string;
  type: number;
  originalStockKind?: number;
  flds: Array<{ name: string; ord: number }>;
  tmpls: Array<{ qfmt: string; afmt: string; ord: number }>;
}

/** Older schema (and „Unterstütze ältere Anki-Versionen“): JSON in the col table. */
function readLegacy(db: Database): Meta {
  const r = rows(db, 'SELECT models, decks, dconf FROM col')[0] ?? [];
  const parse = <T,>(v: SqlValue | undefined): Record<string, T> => {
    try {
      return JSON.parse(str(v ?? '{}')) as Record<string, T>;
    } catch {
      return {};
    }
  };
  const models = new Map<number, AnkiModel>();
  for (const m of Object.values(parse<LegacyModel>(r[0]))) {
    const id = Number(m.id);
    models.set(id, {
      id,
      name: m.name,
      kind: m.originalStockKind === 6 ? 'occlusion' : m.type === 1 ? 'cloze' : 'standard',
      fields: [...m.flds].sort((a, b) => a.ord - b.ord).map((f) => f.name),
      templates: [...m.tmpls].sort((a, b) => a.ord - b.ord).map((t) => ({ qfmt: t.qfmt, afmt: t.afmt })),
    });
  }
  const decks = new Map<number, string>();
  const deckConf = new Map<number, number>();
  for (const d of Object.values(parse<{ id: number | string; name: string; conf?: number; dyn?: number }>(r[1]))) {
    decks.set(Number(d.id), d.name);
    if (d.conf !== undefined) deckConf.set(Number(d.id), Number(d.conf));
  }
  const params = new Map<number, number[]>();
  for (const [id, c] of Object.entries(parse<Record<string, unknown>>(r[2]))) {
    for (const key of ['fsrsParams6', 'fsrsParams5', 'fsrsWeights']) {
      const v = c[key];
      if (Array.isArray(v) && v.length >= 17 && v.every((x) => typeof x === 'number')) {
        params.set(Number(id), v as number[]);
        break;
      }
    }
  }
  return { models, decks, deckConf, params };
}

/**
 * The `media` entry maps zip entry names to file names: JSON {"0": "a.jpg"} in the old format,
 * zstd-compressed protobuf (MediaEntries) in the new one, where each file is zstd-compressed too.
 */
function readMedia(files: Record<string, Uint8Array>): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const list = files.media;
  if (!list) return out;
  const decoded = maybeZstd(list);
  const entries: Array<[string, string]> = [];
  if (decoded[0] === 0x7b /* { */) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(utf8.decode(decoded)) as Record<string, string>)) entries.push([k, v]);
    } catch {
      /* ignore broken list */
    }
  } else {
    tryReadMessage(decoded)
      .filter((m) => m.field === 1 && m.wire === 2)
      .forEach((m, i) => {
        if (m.wire !== 2) return;
        const e = tryReadMessage(m.bytes);
        const name = pbString(e, 1);
        const legacy = pbNumber(e, 255);
        if (name) entries.push([String(legacy ?? i), name]);
      });
  }
  for (const [entry, name] of entries) {
    const b = files[entry];
    if (b && b.length) out.set(name, maybeZstd(b));
  }
  return out;
}
