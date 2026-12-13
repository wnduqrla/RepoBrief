import { describe, expect, it, vi } from 'vitest';
import { GEMINI_BASE, streamGenerate, testApiKey } from '@/lib/gemini';
import { buildRequestBody } from '@/lib/prompt';

const body = buildRequestBody(
  [{ ref: { owner: 'o', name: 'r' }, description: '', topics: [], language: null, readme: '', lowInfo: true }],
  'gemini-3.1-flash-lite',
  'ko',
);

const sse = (...chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x)));
        c.close();
      },
    }),
    { status: 200 },
  );
const part = (t: string, finishReason?: string) =>
  `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] }, ...(finishReason ? { finishReason } : {}) }] })}\n\n`;
const errBody = (status: number, error: unknown) => new Response(JSON.stringify({ error }), { status });

async function collect(f: unknown) {
  const out: string[] = [];
  for await (const t of streamGenerate('k', 'gemini-3.1-flash-lite', body, { fetchFn: f as typeof fetch })) out.push(t);
  return out;
}

describe('streamGenerate', () => {
  it('SSE 조각을 순서대로 yield, 청크 경계에 걸린 줄 처리', async () => {
    const whole = part('문제: ') + part('A', 'STOP');
    const f = vi.fn(async () => sse(whole.slice(0, 17), whole.slice(17)));
    expect((await collect(f)).join('')).toBe('문제: A');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GEMINI_BASE}/gemini-3.1-flash-lite:streamGenerateContent?alt=sse`);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'k', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual(body);
  });

  it('URL에 키를 넣지 않는다', async () => {
    const f = vi.fn(async () => sse(part('x', 'STOP')));
    await collect(f);
    const [url] = f.mock.calls[0] as unknown as [string];
    expect(url).not.toContain('key=');
  });

  it('텍스트 없는 조각(메타데이터)은 건너뛴다', async () => {
    const meta = `data: ${JSON.stringify({ usageMetadata: { totalTokenCount: 3 } })}\n\n`;
    const f = vi.fn(async () => sse(part('a'), meta, part('b', 'STOP')));
    expect(await collect(f)).toEqual(['a', 'b']);
  });

  it('MAX_TOKENS 등으로 끝나면 unknown (잘린 결과를 완성으로 보지 않음)', async () => {
    const f = vi.fn(async () => sse(part('문제: A\n해결: B\n대상: C'), part(' 잘', 'MAX_TOKENS')));
    await expect(collect(f)).rejects.toMatchObject({ kind: 'unknown', detail: 'gemini finishReason MAX_TOKENS' });
  });

  it('finishReason 없이 스트림이 끊기면 network', async () => {
    const f = vi.fn(async () => sse(part('문제: A')));
    await expect(collect(f)).rejects.toMatchObject({ kind: 'network' });
  });

  it('429는 rate-limited와 retryDelay 초', async () => {
    const f = vi.fn(async () =>
      errBody(429, { code: 429, details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '37s' }] }),
    );
    await expect(collect(f)).rejects.toMatchObject({ kind: 'rate-limited', retryAfterSec: 37 });
  });

  it('API_KEY_INVALID는 invalid-key', async () => {
    const f = vi.fn(async () =>
      errBody(400, { code: 400, details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] }),
    );
    await expect(collect(f)).rejects.toMatchObject({ kind: 'invalid-key' });
  });

  it('403은 invalid-key', async () => {
    const f = vi.fn(async () => errBody(403, { code: 403 }));
    await expect(collect(f)).rejects.toMatchObject({ kind: 'invalid-key' });
  });

  it('그 밖의 400은 unknown, 진단 정보에 상태와 메시지', async () => {
    const f = vi.fn(async () => errBody(400, { code: 400, status: 'INVALID_ARGUMENT', message: 'bad' }));
    await expect(collect(f)).rejects.toMatchObject({ kind: 'unknown', detail: 'gemini http 400 INVALID_ARGUMENT: bad' });
  });

  it('500·502·503·504는 busy(일시적 서버 과부하), 진단 정보 포함', async () => {
    for (const status of [500, 502, 503, 504]) {
      const f = vi.fn(async () => errBody(status, { code: status, status: 'UNAVAILABLE', message: 'The model is overloaded.' }));
      await expect(collect(f)).rejects.toMatchObject({ kind: 'busy', detail: `gemini http ${status} UNAVAILABLE: The model is overloaded.` });
    }
  });

  it('fetch TypeError는 network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(collect(f)).rejects.toMatchObject({ kind: 'network' });
  });

  it('AbortError는 그대로 던진다', async () => {
    const f = vi.fn(async () => {
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(collect(f)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('testApiKey', () => {
  it('GET 모델 조회로 확인', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 200 }));
    expect(await testApiKey('k', 'gemini-3.1-flash-lite', f as unknown as typeof fetch)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GEMINI_BASE}/gemini-3.1-flash-lite`);
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'k' });
  });

  it('잘못된 키는 invalid-key', async () => {
    const f = vi.fn(async () =>
      errBody(400, { details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID' }] }),
    );
    expect(await testApiKey('bad', 'gemini-3.1-flash-lite', f as unknown as typeof fetch)).toEqual({ ok: false, kind: 'invalid-key' });
  });

  it('네트워크 오류는 network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('x');
    });
    expect(await testApiKey('k', 'gemini-3.1-flash-lite', f as unknown as typeof fetch)).toEqual({ ok: false, kind: 'network' });
  });
});
