import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import type { AiSettings, ProviderId } from '../config';
import { USER_PROMPT, systemPrompt } from './prompt';
import { normalizeGuess, PartGuessSchema, type PartGuess } from './schema';

export type AiErrorCode = 'aiKey' | 'aiQuota' | 'aiModel' | 'aiParse' | 'network' | 'other';

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  deepseek: 'DeepSeek',
  anthropic: 'Claude',
  openai: 'OpenAI',
  gemini: 'Gemini',
  custom: 'Custom',
};

export const PROVIDER_KEY_URLS: Partial<Record<ProviderId, string>> = {
  deepseek: 'https://platform.deepseek.com/api_keys',
  anthropic: 'https://platform.claude.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
};

const TIMEOUT_MS = 90_000;

interface Request {
  settings: AiSettings;
  apiKey: string;
  imageBase64: string | null; // JPEG; null = connection test (text only)
  lang: 'en' | 'he';
}

/** Identify a photographed part with the user's chosen provider. */
export async function identifyPart(
  settings: AiSettings,
  apiKey: string,
  imageBase64: string,
  lang: 'en' | 'he',
): Promise<PartGuess> {
  const text = await callProvider({ settings, apiKey, imageBase64, lang });
  try {
    return typeof text === 'string' ? normalizeGuess(text) : normalizeGuess(text);
  } catch {
    throw new AiError('aiParse', 'Could not read the AI answer');
  }
}

/** Cheap text-only request to check key + model. */
export async function testProvider(settings: AiSettings, apiKey: string): Promise<void> {
  await callProvider({ settings, apiKey, imageBase64: null, lang: 'en' });
}

async function callProvider(req: Request): Promise<unknown> {
  const { settings } = req;
  const model = settings.models[settings.provider]?.trim();
  if (!model) throw new AiError('aiModel', 'No model set');
  switch (settings.provider) {
    case 'anthropic':
      return callClaude(req, model);
    case 'gemini':
      return callGemini(req, model);
    case 'deepseek':
      return callOpenAiCompatible(req, model, 'https://api.deepseek.com', 'max_tokens');
    case 'openai':
      return callOpenAiCompatible(req, model, 'https://api.openai.com/v1', 'max_completion_tokens');
    case 'custom': {
      const base = settings.customBaseUrl.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(base)) throw new AiError('other', 'Set a base URL for the custom provider');
      return callOpenAiCompatible(req, model, base, null);
    }
  }
}

// ---------------------------------------------------------------------------
// Claude (official SDK, structured output)
// ---------------------------------------------------------------------------

/** Models that support server-side refusal fallbacks ("default" routing). */
const supportsFallbacks = (model: string) =>
  /^claude-(fable-5|mythos-5|opus-5|sonnet-5-5)/.test(model);

async function callClaude(req: Request, model: string): Promise<unknown> {
  // The key belongs to the phone's owner and stays on their phone, so
  // calling the API directly from the app is intended here.
  const client = new Anthropic({
    apiKey: req.apiKey,
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
    timeout: TIMEOUT_MS,
  });

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (req.imageBase64) {
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: req.imageBase64 } });
  }
  content.push({ type: 'text', text: req.imageBase64 ? USER_PROMPT : 'Reply with {"ok": true}.' });

  try {
    if (!req.imageBase64) {
      await client.messages.create({ model, max_tokens: 1024, messages: [{ role: 'user', content: 'Reply with OK.' }] });
      return { ok: true };
    }
    const response = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
      system: systemPrompt(req.lang),
      messages: [{ role: 'user', content }],
      output_config: { effort: 'medium', format: zodOutputFormat(PartGuessSchema) },
      ...(supportsFallbacks(model)
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
        : {}),
    });
    if (response.stop_reason === 'refusal') throw new AiError('aiParse', 'The model declined');
    if (response.parsed_output) return response.parsed_output;
    const textBlock = response.content.find((b) => b.type === 'text');
    return textBlock && 'text' in textBlock ? textBlock.text : '';
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new AiError('aiKey', err.message);
    }
    if (err instanceof Anthropic.RateLimitError) throw new AiError('aiQuota', err.message);
    if (err instanceof Anthropic.NotFoundError) throw new AiError('aiModel', err.message);
    if (err instanceof Anthropic.BadRequestError) {
      throw new AiError(/credit|billing|balance/i.test(err.message) ? 'aiQuota' : 'aiModel', err.message);
    }
    if (err instanceof Anthropic.APIConnectionError) throw new AiError('network', err.message);
    if (err instanceof Anthropic.APIError) throw new AiError('other', err.message);
    throw new AiError('other', String(err));
  }
}

// ---------------------------------------------------------------------------
// OpenAI-compatible chat completions (DeepSeek, OpenAI, custom)
// ---------------------------------------------------------------------------

async function callOpenAiCompatible(
  req: Request,
  model: string,
  baseUrl: string,
  tokenParam: 'max_tokens' | 'max_completion_tokens' | null,
): Promise<unknown> {
  const userContent = req.imageBase64
    ? [
        { type: 'text', text: USER_PROMPT },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${req.imageBase64}` } },
      ]
    : 'Reply with {"ok": true}.';

  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: req.imageBase64 ? systemPrompt(req.lang) : 'You are a connection test.' },
      { role: 'user', content: userContent },
    ],
  };
  if (tokenParam) body[tokenParam] = req.imageBase64 ? 4000 : 50;

  // DeepSeek sometimes returns blank content; one quiet retry (Postel's law).
  for (let attempt = 0; attempt < 2; attempt++) {
    const json = await postJson(`${baseUrl}/chat/completions`, body, {
      Authorization: `Bearer ${req.apiKey}`,
    });
    const message = (json as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message;
    let text = '';
    if (typeof message?.content === 'string') text = message.content;
    else if (Array.isArray(message?.content)) {
      text = message.content
        .map((p: unknown) => (p && typeof p === 'object' && 'text' in p ? String((p as { text: unknown }).text) : ''))
        .join('');
    }
    if (!req.imageBase64) return { ok: true };
    if (text.trim()) return text;
  }
  throw new AiError('aiParse', 'Empty answer');
}

// ---------------------------------------------------------------------------
// Gemini (REST generateContent)
// ---------------------------------------------------------------------------

async function callGemini(req: Request, model: string): Promise<unknown> {
  const parts: unknown[] = [];
  if (req.imageBase64) parts.push({ inlineData: { mimeType: 'image/jpeg', data: req.imageBase64 } });
  parts.push({ text: req.imageBase64 ? USER_PROMPT : 'Reply with {"ok": true}.' });

  const json = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      ...(req.imageBase64 ? { systemInstruction: { parts: [{ text: systemPrompt(req.lang) }] } } : {}),
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json' },
    },
    { 'x-goog-api-key': req.apiKey },
  );
  if (!req.imageBase64) return { ok: true };
  const candidate = (json as { candidates?: { content?: { parts?: { text?: string }[] } }[] }).candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text.trim()) throw new AiError('aiParse', 'Empty answer');
  return text;
}

// ---------------------------------------------------------------------------

async function postJson(url: string, body: unknown, headers: Record<string, string>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    throw new AiError('network', String(err));
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  if (!res.ok) {
    const detail = text.slice(0, 300);
    if (res.status === 401 || res.status === 403) throw new AiError('aiKey', detail);
    if (res.status === 402 || res.status === 429) throw new AiError('aiQuota', detail);
    if (res.status === 404 || (res.status === 400 && /model|image|vision|modal/i.test(detail))) {
      throw new AiError('aiModel', detail);
    }
    if (res.status === 400 && /api.?key/i.test(detail)) throw new AiError('aiKey', detail);
    throw new AiError('other', `HTTP ${res.status}: ${detail}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new AiError('aiParse', 'Response was not JSON');
  }
}
