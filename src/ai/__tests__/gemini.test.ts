import { describe, expect, it, vi } from 'vitest';
import { GeminiError, generateCards, listModels, rankModels } from '../gemini';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('Gemini (optional)', () => {
  it('ranks models: newest plain flash first, no embedding/image/tts', () => {
    const ranked = rankModels([
      { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-3.8-flash-lite', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-3.8-pro', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-embedding-2', supportedGenerationMethods: ['embedContent'] },
      { name: 'models/gemini-3.8-flash-image', supportedGenerationMethods: ['generateContent'] },
    ]).map((m) => m.id);
    expect(ranked[0]).toBe('gemini-3.8-flash');
    expect(ranked).not.toContain('gemini-embedding-2');
    expect(ranked).not.toContain('gemini-3.8-flash-image');
  });

  it('sends the key only as header, never in the URL', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      ok({ candidates: [{ content: { parts: [{ text: '[{"front":"F","back":"B"}]' }] } }] }),
    );
    const text = await generateCards(
      { key: 'SECRET-KEY', model: 'gemini-3.8-flash', prompt: 'P', material: { text: 'Nudges sind …' } },
      fetchMock as unknown as typeof fetch,
    );
    expect(text).toContain('"front"');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).not.toContain('SECRET-KEY');
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe('SECRET-KEY');
    const body = JSON.parse(String(init!.body));
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.contents[0].parts[0].text).toBe('P');

    await listModels('SECRET-KEY', (async (u: string | URL | Request) => {
      expect(String(u)).not.toContain('SECRET-KEY');
      return ok({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] });
    }) as unknown as typeof fetch);
  });

  it('turns API errors into friendly German messages', async () => {
    const f = (async () =>
      new Response(JSON.stringify({ error: { message: 'API key not valid' } }), { status: 400 })) as unknown as typeof fetch;
    await expect(listModels('x', f)).rejects.toThrow(GeminiError);
    await expect(listModels('x', f)).rejects.toThrow(/abgelehnt/);
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    await expect(listModels('x', offline)).rejects.toThrow(/Internet/);
  });
});
