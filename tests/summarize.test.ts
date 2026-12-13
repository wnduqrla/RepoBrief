import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CacheEntry } from '@/lib/cache';
import { SummarizeError } from '@/lib/errors';
import { SYSTEM_INSTRUCTIONS, type GeminiRequestBody } from '@/lib/prompt';
import { BUSY_RETRY_DELAYS_MS, prefetchIfNeeded, summarize, SUMMARIZE_TIMEOUT_MS, type SummarizeDeps } from '@/lib/summarize';
import type { RepoContext, SummarizeEvent } from '@/lib/types';

const ref = { owner: 'o', name: 'r' };
const ctx: RepoContext = { ref, description: 'd', topics: [], language: null, readme: 'x', lowInfo: true };
const summary = { problem: 'A', solution: 'B', audience: 'C' };

function makeDeps(over: Partial<SummarizeDeps> = {}, chunks: string[] = ['문제: A\n', '해결: B\n', '대상: C']) {
  const deps: SummarizeDeps = {
    getApiKey: vi.fn(async () => 'k'),
    getModel: vi.fn(async () => 'gemini-3.1-flash-lite' as const),
    getLocale: vi.fn(async () => 'ko' as const),
    loadContext: vi.fn(async () => ctx),
    stream: vi.fn(async function* () {
      for (const c of chunks) yield c;
    }),
    getCached: vi.fn(async () => null),
    setCached: vi.fn(async () => {}),
    now: () => 1234,
    ...over,
  };
  return deps;
}

async function run(deps: SummarizeDeps, signal = new AbortController().signal) {
  const events: SummarizeEvent[] = [];
  await summarize(ref, deps, (e) => events.push(e), signal);
  return events;
}

describe('summarize', () => {
  it('키 없으면 no-key만', async () => {
    const deps = makeDeps({ getApiKey: vi.fn(async () => '') });
    expect(await run(deps)).toEqual([{ type: 'error', kind: 'no-key' }]);
    expect(deps.loadContext).not.toHaveBeenCalled();
  });

  it('hint를 loadContext로 넘긴다', async () => {
    const deps = makeDeps();
    const hint = { description: 'd', language: 'Go' };
    await summarize(ref, deps, () => {}, new AbortController().signal, hint);
    expect(deps.loadContext).toHaveBeenCalledWith(ref, hint);
  });

  it('prefetchIfNeeded가 hint를 prefetch로 넘긴다', async () => {
    const prefetch = vi.fn();
    const hint = { description: 'd' };
    await prefetchIfNeeded(ref, makeDeps(), prefetch, hint);
    expect(prefetch).toHaveBeenCalledWith(ref, hint);
  });

  it('캐시 있으면 즉시 done cached', async () => {
    const entry: CacheEntry = { summary, model: 'gemini-3.1-flash-lite', locale: 'ko', lowInfo: false, createdAt: 1 };
    const deps = makeDeps({ getCached: vi.fn(async () => entry) });
    expect(await run(deps)).toEqual([
      { type: 'done', summary, model: 'gemini-3.1-flash-lite', lowInfo: false, cached: true },
    ]);
    expect(deps.stream).not.toHaveBeenCalled();
    expect(deps.loadContext).not.toHaveBeenCalled();
  });

  it('비공개면 private 오류, Gemini 호출 없음', async () => {
    const deps = makeDeps({
      loadContext: vi.fn(async () => {
        throw new SummarizeError('private');
      }),
    });
    expect(await run(deps)).toEqual([{ type: 'error', kind: 'private' }]);
    expect(deps.stream).not.toHaveBeenCalled();
  });

  it('정상 흐름: start → delta 누적 → done, 캐시 저장', async () => {
    const deps = makeDeps();
    expect(await run(deps)).toEqual([
      { type: 'start', model: 'gemini-3.1-flash-lite' },
      { type: 'delta', text: '문제: A\n' },
      { type: 'delta', text: '문제: A\n해결: B\n' },
      { type: 'delta', text: '문제: A\n해결: B\n대상: C' },
      { type: 'done', summary, model: 'gemini-3.1-flash-lite', lowInfo: true, cached: false },
    ]);
    expect(deps.setCached).toHaveBeenCalledWith(ref, {
      summary,
      model: 'gemini-3.1-flash-lite',
      locale: 'ko',
      lowInfo: true,
      createdAt: 1234,
    });
    expect(deps.getCached).toHaveBeenCalledWith(ref, 'gemini-3.1-flash-lite', 'ko');
  });

  it('형식이 깨지면 unknown, 캐시 안 함, 빠진 항목을 진단 정보로', async () => {
    const deps = makeDeps({}, ['문제: A\n해결: B']);
    const events = await run(deps);
    expect(events.at(-1)).toEqual({ type: 'error', kind: 'unknown', detail: 'parse: missing audience (len 11)' });
    expect(deps.setCached).not.toHaveBeenCalled();
  });

  it('Gemini 오류는 그 kind와 재시도 초를 전달', async () => {
    const deps = makeDeps({
      stream: vi.fn(async function* () {
        throw new SummarizeError('rate-limited', 12);
      }),
    });
    expect((await run(deps)).at(-1)).toEqual({ type: 'error', kind: 'rate-limited', retryAfterSec: 12 });
  });

  it('예상 못 한 예외는 unknown, 메시지를 진단 정보로', async () => {
    const deps = makeDeps({
      loadContext: vi.fn(async () => {
        throw new Error('boom');
      }),
    });
    expect(await run(deps)).toEqual([{ type: 'error', kind: 'unknown', detail: 'Error: boom' }]);
  });

  it('SummarizeError의 진단 정보를 그대로 전달', async () => {
    const deps = makeDeps({
      stream: vi.fn(async function* () {
        throw new SummarizeError('unknown', undefined, 'gemini http 503 UNAVAILABLE: busy');
      }),
    });
    expect((await run(deps)).at(-1)).toEqual({ type: 'error', kind: 'unknown', detail: 'gemini http 503 UNAVAILABLE: busy' });
  });

  it('중간에 abort되면 이벤트·캐시 없이 끝남', async () => {
    const controller = new AbortController();
    const deps = makeDeps({
      stream: vi.fn(async function* () {
        yield '문제: A\n';
        controller.abort();
        yield '해결: B\n';
        yield '대상: C';
      }),
    });
    const events = await run(deps, controller.signal);
    expect(events).toEqual([
      { type: 'start', model: 'gemini-3.1-flash-lite' },
      { type: 'delta', text: '문제: A\n' },
    ]);
    expect(deps.setCached).not.toHaveBeenCalled();
  });

  it('abort로 stream이 AbortError를 던져도 조용히 끝남', async () => {
    const controller = new AbortController();
    const deps = makeDeps({
      stream: vi.fn(async function* () {
        controller.abort();
        throw new DOMException('aborted', 'AbortError');
      }),
    });
    const events = await run(deps, controller.signal);
    expect(events).toEqual([{ type: 'start', model: 'gemini-3.1-flash-lite' }]);
  });
});

describe('summarize 언어', () => {
  it('설정 언어로 요약을 요청하고 그 언어로 캐시한다', async () => {
    const deps = makeDeps({ getLocale: vi.fn(async () => 'en' as const) }, ['Problem: A\n', 'Solution: B\n', 'Audience: C']);
    const events = await run(deps);
    const body = (deps.stream as ReturnType<typeof vi.fn>).mock.calls[0]![2] as GeminiRequestBody;
    expect(body.systemInstruction.parts[0]!.text).toBe(SYSTEM_INSTRUCTIONS.en);
    expect(events.at(-1)).toMatchObject({ type: 'done', summary: { problem: 'A', solution: 'B', audience: 'C' } });
    expect(deps.setCached).toHaveBeenCalledWith(ref, expect.objectContaining({ locale: 'en' }));
  });
});

describe('summarize 시간 제한', () => {
  afterEach(() => vi.useRealTimers());

  it('응답이 멈추면 30초 뒤 network 오류로 끝나고 캐시 안 함', async () => {
    vi.useFakeTimers();
    const deps = makeDeps({
      stream: vi.fn(async function* (_k: string, _m: unknown, _b: unknown, signal: AbortSignal) {
        yield '문제: A\n';
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
      }) as unknown as SummarizeDeps['stream'],
    });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), new AbortController().signal);
    await vi.advanceTimersByTimeAsync(SUMMARIZE_TIMEOUT_MS);
    await done;
    expect(SUMMARIZE_TIMEOUT_MS).toBe(30_000);
    expect(events.at(-1)).toEqual({ type: 'error', kind: 'network', detail: 'timeout 30000ms at gemini-stream (6 chars)' });
    expect(deps.setCached).not.toHaveBeenCalled();
  });
});

describe('prefetchIfNeeded', () => {
  it('캐시에 있으면 미리 받지 않는다', async () => {
    const prefetch = vi.fn();
    const entry: CacheEntry = { summary, model: 'gemini-3.1-flash-lite', locale: 'ko', lowInfo: false, createdAt: 1 };
    await prefetchIfNeeded(ref, makeDeps({ getCached: vi.fn(async () => entry) }), prefetch);
    expect(prefetch).not.toHaveBeenCalled();
  });

  it('캐시에 없으면 미리 받는다', async () => {
    const prefetch = vi.fn();
    await prefetchIfNeeded(ref, makeDeps(), prefetch);
    expect(prefetch).toHaveBeenCalledWith(ref, undefined);
  });

  it('키가 없으면 미리 받지 않는다', async () => {
    const prefetch = vi.fn();
    await prefetchIfNeeded(ref, makeDeps({ getApiKey: vi.fn(async () => '') }), prefetch);
    expect(prefetch).not.toHaveBeenCalled();
  });
});

describe('summarize: Gemini 과부하(busy) 자동 재시도', () => {
  afterEach(() => vi.useRealTimers());

  function busyThen(failures: number) {
    let calls = 0;
    const stream = vi.fn(async function* () {
      calls++;
      if (calls <= failures) throw new SummarizeError('busy', undefined, 'gemini http 503 UNAVAILABLE: high demand');
      yield '문제: A\n해결: B\n대상: C';
    });
    return stream as unknown as SummarizeDeps['stream'];
  }

  it('재시도 간격은 1초, 2초', () => {
    expect(BUSY_RETRY_DELAYS_MS).toEqual([1000, 2000]);
  });

  it('두 번 busy여도 세 번째에 성공하면 오류 없이 done', async () => {
    vi.useFakeTimers();
    const deps = makeDeps({ stream: busyThen(2) });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), new AbortController().signal);
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(deps.stream).toHaveBeenCalledTimes(3);
    expect(events.some((e) => e.type === 'error')).toBe(false);
    expect(events.at(-1)).toMatchObject({ type: 'done', summary });
  });

  it('세 번 모두 busy면 busy 오류(진단 정보 포함)', async () => {
    vi.useFakeTimers();
    const deps = makeDeps({ stream: busyThen(3) });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), new AbortController().signal);
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(deps.stream).toHaveBeenCalledTimes(3);
    expect(events.at(-1)).toEqual({ type: 'error', kind: 'busy', detail: 'gemini http 503 UNAVAILABLE: high demand' });
  });

  it('rate-limited(429)는 재시도하지 않는다', async () => {
    const stream = vi.fn(async function* () {
      throw new SummarizeError('rate-limited', 30);
    });
    const deps = makeDeps({ stream: stream as unknown as SummarizeDeps['stream'] });
    await run(deps);
    expect(deps.stream).toHaveBeenCalledTimes(1);
  });

  it('재시도 대기 중에 접으면 조용히 끝난다', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const deps = makeDeps({ stream: busyThen(5) });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), controller.signal);
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await vi.advanceTimersByTimeAsync(5000);
    await done;
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(events.some((e) => e.type === 'error')).toBe(false);
  });
});

describe('summarize: 시간 초과 단계 진단', () => {
  afterEach(() => vi.useRealTimers());

  it('README를 받다가 멈추면 github 단계', async () => {
    vi.useFakeTimers();
    const deps = makeDeps({ loadContext: vi.fn(() => new Promise<RepoContext>(() => {})) });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), new AbortController().signal);
    await vi.advanceTimersByTimeAsync(SUMMARIZE_TIMEOUT_MS);
    await done;
    expect(events.at(-1)).toEqual({ type: 'error', kind: 'network', detail: 'timeout 30000ms at github' });
  });

  it('Gemini 첫 응답을 기다리다 멈추면 gemini-wait 단계', async () => {
    vi.useFakeTimers();
    const deps = makeDeps({
      stream: vi.fn(async function* (_k: string, _m: unknown, _b: unknown, signal: AbortSignal) {
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
      }) as unknown as SummarizeDeps['stream'],
    });
    const events: SummarizeEvent[] = [];
    const done = summarize(ref, deps, (e) => events.push(e), new AbortController().signal);
    await vi.advanceTimersByTimeAsync(SUMMARIZE_TIMEOUT_MS);
    await done;
    expect(events.at(-1)).toEqual({ type: 'error', kind: 'network', detail: 'timeout 30000ms at gemini-wait' });
  });
});
