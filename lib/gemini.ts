import { SummarizeError } from './errors';
import type { GeminiRequestBody } from './prompt';
import type { ErrorKind, ModelId } from './types';

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

interface GeminiErrorDetail {
  '@type'?: string;
  reason?: string;
  retryDelay?: string;
}

async function errorFromResponse(res: Response): Promise<SummarizeError> {
  let details: GeminiErrorDetail[] = [];
  let status = '';
  let message = '';
  try {
    const parsed = (await res.json()) as {
      error?: { details?: GeminiErrorDetail[]; status?: string; message?: string };
    };
    details = parsed.error?.details ?? [];
    status = parsed.error?.status ?? '';
    message = parsed.error?.message ?? '';
  } catch {
    // 본문이 JSON이 아니면 상태 코드만으로 판단한다.
  }

  if (res.status === 429) {
    const delay = details.find((d) => d['@type']?.endsWith('RetryInfo'))?.retryDelay;
    const sec = delay ? Number.parseFloat(delay) : Number.NaN;
    return new SummarizeError('rate-limited', Number.isFinite(sec) ? Math.ceil(sec) : undefined);
  }
  if (res.status === 401 || res.status === 403) return new SummarizeError('invalid-key');
  if (res.status === 400 && details.some((d) => d.reason === 'API_KEY_INVALID')) {
    return new SummarizeError('invalid-key');
  }
  const detail = `gemini http ${res.status}${status ? ` ${status}` : ''}${message ? `: ${message.slice(0, 200)}` : ''}`;
  // 5xx는 Gemini 쪽 일시적 과부하(예: 503 "high demand"). 잠시 뒤 다시 하면 된다.
  if ([500, 502, 503, 504].includes(res.status)) return new SummarizeError('busy', undefined, detail);
  return new SummarizeError('unknown', undefined, detail);
}

async function request(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetchFn(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    if (e instanceof TypeError) throw new SummarizeError('network');
    throw e;
  }
}

function parseChunk(data: string): { text: string; finishReason?: string } {
  try {
    const chunk = JSON.parse(data) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    };
    const candidate = chunk.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    return { text, finishReason: candidate?.finishReason };
  } catch {
    return { text: '' };
  }
}

export async function* streamGenerate(
  apiKey: string,
  model: ModelId,
  body: GeminiRequestBody,
  opts: { fetchFn?: typeof fetch; signal?: AbortSignal } = {},
): AsyncGenerator<string> {
  const res = await request(opts.fetchFn ?? fetch, `${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) throw await errorFromResponse(res);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let finishReason: string | undefined;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += value;
      const lines = buffer.split('\n');
      buffer = done ? '' : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const chunk = parseChunk(line.slice(5).trim());
        if (chunk.finishReason) finishReason = chunk.finishReason;
        if (chunk.text) yield chunk.text;
      }
      if (done) break;
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    if (e instanceof SummarizeError) throw e;
    throw new SummarizeError('network');
  } finally {
    reader.releaseLock();
  }
  // STOP이 아닌 종료(MAX_TOKENS, SAFETY 등)는 잘린 결과일 수 있으니 완성으로 보지 않는다.
  if (!finishReason) throw new SummarizeError('network', undefined, 'gemini stream ended without finishReason');
  if (finishReason !== 'STOP') throw new SummarizeError('unknown', undefined, `gemini finishReason ${finishReason}`);
}

export async function testApiKey(
  apiKey: string,
  model: ModelId,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true } | { ok: false; kind: ErrorKind }> {
  try {
    const res = await request(fetchFn, `${GEMINI_BASE}/${model}`, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
    });
    if (res.ok) return { ok: true };
    return { ok: false, kind: (await errorFromResponse(res)).kind };
  } catch (e) {
    return { ok: false, kind: e instanceof SummarizeError ? e.kind : 'unknown' };
  }
}
