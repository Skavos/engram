import { dailyLimit } from '../core/goal';
import { TONES } from '../core/tones';
import { withTones } from './repo';
import { z } from 'zod';
import { configureScheduler } from '../core/scheduler';
import { db } from './db';

export const BACKUP_FORMAT = 'engram-backup';
/** v2: media (images) as base64. v1 backups still restore. */
export const BACKUP_VERSION = 2;

const date = z.union([z.string(), z.number(), z.date()]).transform((v, ctx) => {
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'Ungültiges Datum' });
    return z.NEVER;
  }
  return d;
});
const optDate = date.optional().nullable().transform((v) => v ?? undefined);

const fsrsCard = z.object({
  due: date,
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  scheduled_days: z.number(),
  learning_steps: z.number(),
  reps: z.number(),
  lapses: z.number(),
  state: z.number().int().min(0).max(3),
  last_review: optDate,
});

const source = z.object({ doc: z.string(), page: z.number().optional() });

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1).max(BACKUP_VERSION),
  exportedAt: date,
  decks: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(['theorie', 'mint']),
      examDate: z.string().optional(),
      examStatus: z.enum(['unknown', 'none']).optional(),
      tone: z.enum(TONES).optional(),
    }),
  ),
  cards: z.array(
    z.object({
      id: z.string(),
      deckId: z.string(),
      front: z.string(),
      back: z.string(),
      explanation: z.string().optional(),
      source: source.optional(),
      topic: z.string().optional(),
      cardType: z.enum(['basic', 'method', 'steps']).optional(),
      steps: z.array(z.string()).optional(),
      weight: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      fsrs: fsrsCard,
      suspended: z.boolean(),
      createdAt: date,
      lapseBaseline: z.number().optional(),
      freshSince: date.optional(),
      noteId: z.string().optional(),
      ankiKey: z.string().optional(),
      ankiHash: z.string().optional(),
    }),
  ),
  reviewLogs: z.array(
    z.object({
      cardId: z.string(),
      deckId: z.string(),
      sessionId: z.string(),
      durationMs: z.number().optional(),
      rating: z.number().int().min(0).max(4),
      state: z.number().int().min(0).max(3),
      due: date,
      stability: z.number(),
      difficulty: z.number(),
      elapsed_days: z.number(),
      last_elapsed_days: z.number(),
      scheduled_days: z.number(),
      learning_steps: z.number(),
      review: date,
    }),
  ),
  drafts: z.array(
    z.object({
      id: z.string(),
      deckId: z.string(),
      front: z.string(),
      back: z.string(),
      source: source.optional(),
      topic: z.string().optional(),
      cardType: z.enum(['basic', 'method', 'steps']).optional(),
      steps: z.array(z.string()).optional(),
      revises: z.string().optional(),
      split: z.boolean().optional(),
      keeps: z.string().optional(),
      weight: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      why: z.string().optional(),
      importedAt: date,
    }),
  ),
  media: z
    .array(z.object({ name: z.string(), type: z.string(), data: z.string() }))
    .optional(),
  settings: z.object({
    dailyMinutes: z.number(),
    maxMinutes: z.number().optional(),
    maxCards: z.number().optional(),
    lastActiveAt: optDate,
    lastBackupAt: optDate,
    fsrsWeights: z.array(z.number()).optional(),
    fsrsSource: z.enum(['anki', 'auto']).optional(),
    fsrsOptimizedAt: optDate,
    fsrsOptimizedReviews: z.number().optional(),
    fsrsOptimizeAdopted: z.boolean().optional(),
    fineGrades: z.boolean().optional(),
    studyCue: z.string().optional(),
    studyCueElse: z.string().optional(),
    studyCueAsked: z.boolean().optional(),
  }),
});

export type Backup = z.input<typeof backupSchema>;

/** Complete data export (§7). The Gemini key stays on the device and is not exported. */
export async function exportBackup(now = new Date()): Promise<string> {
  // One moment for all tables, so cards and history belong together.
  const [decks, cards, logs, drafts, settingsRow, media] = await db.transaction('r', db.tables, () =>
    Promise.all([
      db.decks.toArray(),
      db.cards.toArray(),
      db.reviewLogs.toArray(),
      db.drafts.toArray(),
      db.settings.get('settings'),
      db.media.toArray(),
    ]),
  );
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    decks,
    cards,
    reviewLogs: logs.map(({ id: _id, ...rest }) => rest),
    drafts,
    media: media.map((m) => ({ name: m.name, type: m.type, data: toBase64(m.bytes) })),
    settings: {
      dailyMinutes: settingsRow?.dailyMinutes ?? 15,
      maxMinutes: settingsRow?.maxMinutes,
      maxCards: settingsRow?.maxCards,
      lastActiveAt: settingsRow?.lastActiveAt,
      lastBackupAt: now,
      fsrsWeights: settingsRow?.fsrsWeights,
      fsrsSource: settingsRow?.fsrsSource,
      fsrsOptimizedAt: settingsRow?.fsrsOptimizedAt,
      fsrsOptimizedReviews: settingsRow?.fsrsOptimizedReviews,
      fsrsOptimizeAdopted: settingsRow?.fsrsOptimizeAdopted,
      fineGrades: settingsRow?.fineGrades,
      studyCue: settingsRow?.studyCue,
      studyCueElse: settingsRow?.studyCueElse,
      studyCueAsked: settingsRow?.studyCueAsked,
    },
  };
  const json = JSON.stringify(backup, null, 1);
  // A backup is worth what can be read back from it: try it now, not on the day it is needed.
  const check = backupSchema.safeParse(JSON.parse(json));
  if (!check.success) throw new Error(`Backup cannot be restored: ${JSON.stringify(check.error.issues[0])}`);
  return json;
}

const NOT_A_BACKUP = 'Das ist keine Sicherung aus Recall. Es wurde nichts geändert.';

export type RestoreResult = { ok: true; cards: number; decks: number } | { ok: false; error: string };

/** Replaces all data with the backup's content – validated first, all-or-nothing. */
export async function restoreBackup(json: string): Promise<RestoreResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
    // One file for all own apps (Tresor): take Recall's part.
    const common = raw as { format?: string; apps?: { recall?: unknown } } | null;
    if (common?.format === 'tresor-sicherung') raw = common.apps?.recall;
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('Backup rejected', parsed.error.issues[0]);
    return { ok: false, error: NOT_A_BACKUP };
  }
  const b = parsed.data;
  const current = await db.settings.get('settings');
  const keepKey = current?.geminiApiKey;
  const keepModel = current?.geminiModel;
  await db.transaction('rw', [db.decks, db.cards, db.reviewLogs, db.drafts, db.settings, db.media], async () => {
    await Promise.all([db.decks.clear(), db.cards.clear(), db.reviewLogs.clear(), db.drafts.clear()]);
    // Backups before v2 carry no images: keep the ones on the device.
    if (b.media) {
      await db.media.clear();
      await db.media.bulkPut(b.media.map((m) => ({ name: m.name, type: m.type, bytes: fromBase64(m.data) })));
    }
    await db.decks.bulkAdd(withTones(b.decks));
    await db.cards.bulkAdd(b.cards);
    await db.reviewLogs.bulkAdd(b.reviewLogs);
    await db.drafts.bulkAdd(b.drafts);
    await db.settings.put({ key: 'settings', ...b.settings, maxCards: dailyLimit(b.settings), geminiApiKey: keepKey, geminiModel: keepModel });
  });
  configureScheduler(b.settings.fsrsWeights);
  return { ok: true, cards: b.cards.length, decks: b.decks.length };
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(data: string): Uint8Array {
  const s = atob(data);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
