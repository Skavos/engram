/**
 * Optional Gemini import (Phase 3). The key is the user's own, stored only in
 * IndexedDB and sent only as the `x-goog-api-key` header – never in a URL, never
 * in code, never in the repo (§4, §6.9).
 */
const API = 'https://generativelanguage.googleapis.com/v1beta';

export interface GeminiModel {
  id: string;
  label: string;
}

export class GeminiError extends Error {}

type FetchLike = typeof fetch;

function headers(key: string): HeadersInit {
  return { 'x-goog-api-key': key, 'content-type': 'application/json' };
}

async function failure(res: Response): Promise<GeminiError> {
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? '';
  } catch {
    /* ignore */
  }
  if (res.status === 400 && /api key/i.test(detail)) return new GeminiError('Der API-Key wurde abgelehnt. Bitte in den Einstellungen prüfen.');
  if (res.status === 401 || res.status === 403) return new GeminiError('Der API-Key hat keinen Zugriff. Bitte in den Einstellungen prüfen.');
  if (res.status === 429) return new GeminiError('Das Kontingent für den Key ist gerade erschöpft. Später nochmal versuchen oder den Weg über den Chat nehmen.');
  if (res.status === 413) return new GeminiError('Das Material ist zu groß. Teile es auf oder kürze es.');
  if (res.status >= 500) return new GeminiError('Gemini ist gerade nicht erreichbar. Später nochmal versuchen.');
  console.warn('Gemini', res.status, detail);
  return new GeminiError('Gemini hat die Anfrage abgelehnt. Wähle in den Einstellungen ein anderes Modell oder nimm den Weg über den Chat.');
}

interface ListedModel {
  name: string;
  displayName?: string;
  supportedGenerationMethods?: string[];
}

/** Version-ish sort key from an id like "gemini-3.8-flash" → 3.8 */
function versionOf(id: string): number {
  const m = /gemini-(\d+(?:\.\d+)?)/.exec(id);
  return m ? Number(m[1]) : 0;
}

/** Text models that can generateContent, newest first; plain "flash" preferred as default. */
export function rankModels(models: readonly ListedModel[]): GeminiModel[] {
  const usable = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }))
    .filter((m) => /^gemini-/.test(m.id) && !/(embed|image|tts|audio|live|vision|aqa|robotics|computer)/i.test(m.id));
  const score = (id: string) =>
    (/flash/.test(id) && !/lite/.test(id) ? 2 : /flash/.test(id) ? 1 : 0) * 1000 +
    versionOf(id) * 10 -
    (/(preview|exp)/.test(id) ? 5 : 0);
  return usable.sort((a, b) => score(b.id) - score(a.id) || a.id.localeCompare(b.id));
}

export async function listModels(key: string, fetchImpl: FetchLike = fetch): Promise<GeminiModel[]> {
  let res: Response;
  try {
    res = await fetchImpl(`${API}/models?pageSize=200`, { headers: headers(key) });
  } catch {
    throw new GeminiError('Keine Verbindung. Für Gemini braucht es Internet.');
  }
  if (!res.ok) throw await failure(res);
  const body = (await res.json()) as { models?: ListedModel[] };
  const ranked = rankModels(body.models ?? []);
  if (ranked.length === 0) throw new GeminiError('Für diesen Key ist kein passendes Gemini-Modell verfügbar.');
  return ranked;
}

export interface Material {
  text?: string;
  files?: Array<{ mimeType: string; base64: string; name: string }>;
}

/** Sends prompt + material; returns the raw model text (expected: the JSON array). */
export async function generateCards(
  opts: { key: string; model: string; prompt: string; material: Material; signal?: AbortSignal },
  fetchImpl: FetchLike = fetch,
): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: opts.prompt }];
  for (const f of opts.material.files ?? []) {
    parts.push({ text: `Angehängtes Material: ${f.name}` });
    parts.push({ inlineData: { mimeType: f.mimeType, data: f.base64 } });
  }
  if (opts.material.text?.trim()) parts.push({ text: `Von mir, Material oder Hinweise dazu:\n\n${opts.material.text.trim()}` });

  let res: Response;
  try {
    res = await fetchImpl(`${API}/models/${encodeURIComponent(opts.model)}:generateContent`, {
      method: 'POST',
      headers: headers(opts.key),
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
      }),
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw new GeminiError('Abgebrochen.');
    throw new GeminiError('Keine Verbindung. Für Gemini braucht es Internet.');
  }
  if (!res.ok) throw await failure(res);
  const body = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    promptFeedback?: { blockReason?: string };
  };
  if (body.promptFeedback?.blockReason) throw new GeminiError('Gemini hat das Material nicht verarbeitet (Inhaltsfilter).');
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) throw new GeminiError('Gemini hat keine Karten geliefert. Nochmal versuchen oder Material kürzen.');
  return text;
}

/** File → base64 without the data-URL prefix. */
export async function fileToBase64(file: Blob): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** The answer hit the length limit; in a chat it can be continued. */
export const GEMINI_CUT = 'Die Antwort von Gemini war zu lang und bricht ab. Über den Chat klappt es, dort geht es mit „weiter“ weiter.';
