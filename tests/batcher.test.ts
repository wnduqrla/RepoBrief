import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BATCH_CONCURRENCY,
  BATCH_MAX,
  BATCH_WINDOW_MS,
  batchTimeoutMs,
  createBatcher,
  RATE_LIMIT_PAUSE_DEFAULT_SEC,
  type BatchJob,
} from '@/lib/batcher';
import type { CacheEntry } from '@/lib/cache';
import { SummarizeError } from '@/lib/errors';
import { separatorLine, type GeminiRequestBody } from '@/lib/prompt';
import type { SummarizeDeps } from '@/lib/summarize';
import type { RepoContext, RepoRef, SummarizeEvent } from '@/lib/types';

const MODEL = 'gemini-3.1-flash-lite' as const;

const repo = (i: number): RepoRef => ({ owner: 'o', name: `r${i}` });
const repos = (n: number) => Array.from({ length: n }, (_, i) => repo(i));
const ctxOf = (ref: RepoRef): RepoContext => ({
  ref,
  description: 'd',
  topics: [],
  language: null,
  readme: 'x',
  lowInfo: false,
});
const summaryOf = (ref: RepoRef) => ({ problem: `P ${ref.name}`, solution: `S ${ref.name}`, audience: `A ${ref.name}` });
const block = (ref: RepoRef) => {
  const s = summaryOf(ref);
  return `${separatorLine(ref)}\n문제: ${s.problem}\n해결: ${s.solution}\n대상: ${s.audience}\n`;
};

/** 요청 본문에 든 레포 이름(구분줄) 목록 */
const refsIn = (body: GeminiRequestBody): string[] =>
  [...body.contents[0]!.parts[0]!.text.matchAll(/^=== (.+) ===$/gm)].map((m) => m[1]!);

/** 본문에 든 레포마다 정상 블록을 돌려주는 가짜 Gemini */
async function* answer(_k: string, _m: unknown, body: GeminiRequestBody) {
  for (const name of refsIn(body)) {
    const [owner, n] = name.split('/');
    yield block({ owner: owner!, name: n! });
  }
}

function makeDeps(over: Partial<SummarizeDeps> = {}) {
  const deps: SummarizeDeps = {
    getApiKey: vi.fn(async () => 'k'),
    getModel: vi.fn(async () => MODEL),
    getLocale: vi.fn(async () => 'ko' as const),
    loadContext: vi.fn(async (ref: RepoRef) => ctxOf(ref)),
    stream: vi.fn(answer) as unknown as SummarizeDeps['stream'],
    getCached: vi.fn(async () => null),
    setCached: vi.fn(async () => {}),
    now: () => Date.now(),
    ...over,
  };
  return deps;
}

const asStream = (fn: (k: string, m: unknown, body: GeminiRequestBody, signal: AbortSignal) => AsyncGenerator<string>) =>
  vi.fn(fn) as unknown as SummarizeDeps['stream'];

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return { p, open };
}

const untilAbort = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) reject(new DOMException('aborted', 'AbortError'));
    signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });

function job(ref: RepoRef, auto = true) {
  const ctrl = new AbortController();
  const events: SummarizeEvent[] = [];
  const j: BatchJob = { ref, auto, emit: (e) => events.push(e), signal: ctrl.signal };
  return { job: j, events, ctrl };
}

const streamCalls = (deps: SummarizeDeps) => vi.mocked(deps.stream).mock.calls;
const bodyOf = (deps: SummarizeDeps, call: number) => streamCalls(deps)[call]![2];
const doneOf = (ref: RepoRef) => ({ type: 'done', summary: summaryOf(ref), model: MODEL, lowInfo: false, cached: false });

describe('batcher', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('묶음 상수와 시간 제한', () => {
    expect(BATCH_WINDOW_MS).toBe(200);
    expect(BATCH_MAX).toBe(6);
    expect(BATCH_CONCURRENCY).toBe(2);
    expect(batchTimeoutMs(1)).toBe(30_000);
    expect(batchTimeoutMs(6)).toBe(55_000);
  });

  it('0.2초 안에 들어온 요청을 한 번에 보낸다', async () => {
    const deps = makeDeps();
    const b = createBatcher(deps);
    const jobs = repos(3).map((r) => job(r));
    jobs.forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS - 1);
    expect(deps.stream).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(refsIn(bodyOf(deps, 0))).toEqual(['o/r0', 'o/r1', 'o/r2']);
    jobs.forEach((j, i) => expect(j.events.at(-1)).toEqual(doneOf(repo(i))));
  });

  it('6개가 차면 기다리지 않고 보낸다', async () => {
    const deps = makeDeps();
    const b = createBatcher(deps);
    repos(7).forEach((r) => b.submit(job(r).job));
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(refsIn(bodyOf(deps, 0))).toHaveLength(6);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(deps.stream).toHaveBeenCalledTimes(2);
    expect(refsIn(bodyOf(deps, 1))).toEqual(['o/r6']);
  });

  it('동시에 2묶음까지만 보낸다', async () => {
    const gates = [gate(), gate(), gate()];
    let call = 0;
    const deps = makeDeps({
      stream: vi.fn((k: string, m: unknown, body: GeminiRequestBody, signal: AbortSignal) => {
        const g = gates[call++]!;
        return (async function* () {
          await Promise.race([g.p, untilAbort(signal)]);
          yield* answer(k, m, body);
        })();
      }) as unknown as SummarizeDeps['stream'],
    });
    const b = createBatcher(deps);
    const jobs = repos(14).map((r) => job(r));
    jobs.forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS * 5);
    expect(deps.stream).toHaveBeenCalledTimes(2);
    expect(refsIn(bodyOf(deps, 0))).toEqual(repos(6).map((r) => `o/${r.name}`));
    expect(refsIn(bodyOf(deps, 1))).toEqual(repos(12).slice(6).map((r) => `o/${r.name}`));

    gates[0]!.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.stream).toHaveBeenCalledTimes(3);
    expect(refsIn(bodyOf(deps, 2))).toEqual(['o/r12', 'o/r13']);

    gates[1]!.open();
    gates[2]!.open();
    await vi.advanceTimersByTimeAsync(0);
    jobs.forEach((j, i) => expect(j.events.at(-1)).toEqual(doneOf(repo(i))));
  });

  it('레포별로 start·delta·done을 나눠 보낸다', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const text = block(a) + block(c);
    const deps = makeDeps({
      stream: asStream(async function* () {
        for (let i = 0; i < text.length; i += 7) yield text.slice(i, i + 7);
      }),
    });
    const b = createBatcher(deps);
    const ja = job(a);
    const jc = job(c);
    b.submit(ja.job);
    b.submit(jc.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);

    for (const [j, ref, other] of [
      [ja, a, c],
      [jc, c, a],
    ] as const) {
      expect(j.events[0]).toEqual({ type: 'start', model: MODEL });
      const deltas = j.events.filter((e) => e.type === 'delta');
      expect(deltas.length).toBeGreaterThan(1);
      for (const d of deltas) {
        expect(d.text).not.toContain(summaryOf(other).problem);
        expect(d.text).not.toContain('===');
      }
      expect(j.events.at(-1)).toEqual(doneOf(ref));
      expect(j.events.filter((e) => e.type === 'done')).toHaveLength(1);
    }
    expect(deps.setCached).toHaveBeenCalledTimes(2);
    expect(deps.setCached).toHaveBeenCalledWith(a, expect.objectContaining({ summary: summaryOf(a), model: MODEL, locale: 'ko' }));
    expect(deps.setCached).toHaveBeenCalledWith(c, expect.objectContaining({ summary: summaryOf(c), model: MODEL, locale: 'ko' }));
  });

  it('다음 구분줄이 오면 앞 레포는 스트림이 끝나기 전에 done', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const g = gate();
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield block(a);
        yield `${separatorLine(c)}\n문제: ${summaryOf(c).problem}\n`;
        await g.p;
        yield `해결: ${summaryOf(c).solution}\n대상: ${summaryOf(c).audience}\n`;
      }),
    });
    const b = createBatcher(deps);
    const ja = job(a);
    const jc = job(c);
    b.submit(ja.job);
    b.submit(jc.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    expect(jc.events.at(-1)).toEqual({ type: 'delta', text: `문제: ${summaryOf(c).problem}` });

    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(jc.events.at(-1)).toEqual(doneOf(c));
  });

  it('스트림이 중간에 실패하면 완성된 레포는 done, 나머지만 오류', async () => {
    const [a, c, d] = repos(3) as [RepoRef, RepoRef, RepoRef];
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield block(a);
        yield `${separatorLine(c)}\n문제: ${summaryOf(c).problem}\n`;
        throw new SummarizeError('unknown', undefined, 'gemini finish MAX_TOKENS');
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc, jd] = [job(a), job(c), job(d)];
    [ja, jc, jd].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    const err = { type: 'error', kind: 'unknown', detail: 'gemini finish MAX_TOKENS' };
    expect(jc.events.at(-1)).toEqual(err);
    expect(jd.events.at(-1)).toEqual(err);
    expect(deps.setCached).toHaveBeenCalledTimes(1);
    expect(deps.setCached).toHaveBeenCalledWith(a, expect.anything());
  });

  it('레포 하나짜리 묶음은 구분줄 없이 세 줄만 와도 done', async () => {
    const a = repo(0);
    const s = summaryOf(a);
    const text = `문제: ${s.problem}\n해결: ${s.solution}\n대상: ${s.audience}\n`;
    const deps = makeDeps({
      stream: asStream(async function* () {
        for (let i = 0; i < text.length; i += 5) yield text.slice(i, i + 5);
      }),
    });
    const b = createBatcher(deps);
    const ja = job(a, false);
    b.submit(ja.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events[0]).toEqual({ type: 'start', model: MODEL });
    expect(ja.events.filter((e) => e.type === 'delta').length).toBeGreaterThan(1);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    expect(deps.setCached).toHaveBeenCalledWith(a, expect.objectContaining({ summary: s }));
  });

  it('블록이 없는 레포는 그 레포만 오류', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield block(a);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    expect(jc.events).toEqual([
      { type: 'start', model: MODEL },
      { type: 'error', kind: 'unknown', detail: 'batch: missing block' },
    ]);
    expect(deps.setCached).toHaveBeenCalledTimes(1);
  });

  it('형식이 빠진 레포는 그 레포만 unknown, 빠진 항목을 진단 정보로', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const broken = '문제: 뭔가\n';
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield `${separatorLine(a)}\n${broken}`;
        yield block(c);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events.at(-1)).toEqual({
      type: 'error',
      kind: 'unknown',
      detail: `parse: missing solution,audience (len ${broken.trim().length})`,
    });
    expect(jc.events.at(-1)).toEqual(doneOf(c));
    expect(deps.setCached).toHaveBeenCalledTimes(1);
  });

  it('README 받기에 실패한 레포만 오류, 나머지는 요약', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const deps = makeDeps({
      loadContext: vi.fn(async (ref: RepoRef) => {
        if (ref.name === c.name) throw new SummarizeError('github-rate-limited', 60, 'github http 403');
        return ctxOf(ref);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(jc.events).toEqual([{ type: 'error', kind: 'github-rate-limited', retryAfterSec: 60, detail: 'github http 403' }]);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(refsIn(bodyOf(deps, 0))).toEqual(['o/r0']);
  });

  it('캐시가 있으면 묶지 않고 바로 done', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const entry: CacheEntry = { summary: summaryOf(a), model: MODEL, locale: 'ko', lowInfo: true, createdAt: 1 };
    const deps = makeDeps({ getCached: vi.fn(async (ref: RepoRef) => (ref.name === a.name ? entry : null)) });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(0);
    expect(ja.events).toEqual([{ type: 'done', summary: summaryOf(a), model: MODEL, lowInfo: true, cached: true }]);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(refsIn(bodyOf(deps, 0))).toEqual(['o/r1']);
    expect(deps.loadContext).toHaveBeenCalledTimes(1);
  });

  it('키가 없으면 no-key', async () => {
    const deps = makeDeps({ getApiKey: vi.fn(async () => '') });
    const b = createBatcher(deps);
    const j = job(repo(0), false);
    b.submit(j.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(j.events).toEqual([{ type: 'error', kind: 'no-key' }]);
    expect(deps.stream).not.toHaveBeenCalled();
  });

  it('같은 레포를 두 번 요청하면 Gemini는 한 번, 두 emit 모두 done', async () => {
    const a = repo(0);
    const deps = makeDeps();
    const b = createBatcher(deps);
    const [j1, j2] = [job(a), job({ owner: 'O', name: 'R0' })];
    [j1, j2].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(refsIn(bodyOf(deps, 0))).toEqual(['o/r0']);
    expect(deps.loadContext).toHaveBeenCalledTimes(1);
    expect(j1.events.at(-1)).toEqual(doneOf(a));
    expect(j2.events.at(-1)).toEqual(doneOf(a));
    expect(deps.setCached).toHaveBeenCalledTimes(1);
  });

  it('진행 중에 붙은 요청은 지금까지의 delta를 바로 받는다', async () => {
    const a = repo(0);
    const g = gate();
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield `${separatorLine(a)}\n문제: ${summaryOf(a).problem}\n`;
        await g.p;
        yield `해결: ${summaryOf(a).solution}\n대상: ${summaryOf(a).audience}\n`;
      }),
    });
    const b = createBatcher(deps);
    const j1 = job(a);
    b.submit(j1.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);

    const j2 = job(a);
    b.submit(j2.job);
    await vi.advanceTimersByTimeAsync(0);
    expect(j2.events).toEqual([
      { type: 'start', model: MODEL },
      { type: 'delta', text: `문제: ${summaryOf(a).problem}` },
    ]);

    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(j1.events.at(-1)).toEqual(doneOf(a));
    expect(j2.events.at(-1)).toEqual(doneOf(a));
  });

  it('한 레포만 abort되면 그 레포 이벤트만 끊고 나머지는 계속', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const g = gate();
    let geminiSignal: AbortSignal | undefined;
    const deps = makeDeps({
      stream: asStream(async function* (_k, _m, _b, signal) {
        geminiSignal = signal;
        yield `${separatorLine(a)}\n문제: ${summaryOf(a).problem}\n`;
        await g.p;
        yield `해결: ${summaryOf(a).solution}\n대상: ${summaryOf(a).audience}\n`;
        yield block(c);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    const before = ja.events.length;
    ja.ctrl.abort();

    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(geminiSignal!.aborted).toBe(false);
    expect(ja.events).toHaveLength(before);
    expect(jc.events.at(-1)).toEqual(doneOf(c));
    // 확정된 결과는 포트가 끊겨도 캐시에 저장한다
    expect(deps.setCached).toHaveBeenCalledWith(a, expect.objectContaining({ summary: summaryOf(a) }));
  });

  it('모두 abort되면 Gemini 요청을 abort', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    let geminiSignal: AbortSignal | undefined;
    const deps = makeDeps({
      stream: asStream(async function* (_k, _m, _b, signal) {
        geminiSignal = signal;
        yield `${separatorLine(a)}\n문제: ${summaryOf(a).problem}\n`;
        await untilAbort(signal);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    const counts = [ja.events.length, jc.events.length];
    ja.ctrl.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(geminiSignal!.aborted).toBe(false);
    jc.ctrl.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(geminiSignal!.aborted).toBe(true);
    expect([ja.events.length, jc.events.length]).toEqual(counts);
    expect(deps.setCached).not.toHaveBeenCalled();

    // 끝난 묶음은 자리를 비우고, 같은 레포를 다시 요청하면 새로 보낸다
    const again = job(a);
    b.submit(again.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(deps.stream).toHaveBeenCalledTimes(2);
  });

  it('대기 중에 abort되면 묶음에서 뺀다', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const deps = makeDeps();
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(0);
    ja.ctrl.abort();
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(refsIn(bodyOf(deps, 0))).toEqual(['o/r1']);
    expect(ja.events).toEqual([]);
    expect(jc.events.at(-1)).toEqual(doneOf(c));
  });

  it('busy이고 받은 글자가 없으면 재시도', async () => {
    let calls = 0;
    const deps = makeDeps({
      stream: asStream(async function* (k, m, body) {
        calls++;
        if (calls <= 2) throw new SummarizeError('busy', undefined, 'gemini http 503');
        yield* answer(k, m, body);
      }),
    });
    const b = createBatcher(deps);
    const jobs = repos(2).map((r) => job(r));
    jobs.forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS + 3000);
    expect(deps.stream).toHaveBeenCalledTimes(3);
    jobs.forEach((j, i) => {
      expect(j.events.some((e) => e.type === 'error')).toBe(false);
      expect(j.events.at(-1)).toEqual(doneOf(repo(i)));
    });
  });

  it('busy라도 이미 글자를 받았으면 재시도하지 않는다', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const deps = makeDeps({
      stream: asStream(async function* () {
        yield block(a);
        throw new SummarizeError('busy', undefined, 'gemini http 503');
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS + 3000);
    expect(deps.stream).toHaveBeenCalledTimes(1);
    expect(jc.events.at(-1)).toEqual({ type: 'error', kind: 'busy', detail: 'gemini http 503' });
  });

  it('시간 초과는 network', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const partial = `${separatorLine(c)}\n문제: ${summaryOf(c).problem}\n`;
    const deps = makeDeps({
      stream: asStream(async function* (_k, _m, _b, signal) {
        yield block(a);
        yield partial;
        await untilAbort(signal);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS + batchTimeoutMs(2) - 1);
    expect(jc.events.at(-1)?.type).toBe('delta');
    await vi.advanceTimersByTimeAsync(1);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    const chars = block(a).length + partial.length;
    expect(jc.events.at(-1)).toEqual({
      type: 'error',
      kind: 'network',
      detail: `timeout ${batchTimeoutMs(2)}ms at gemini-stream (${chars} chars)`,
    });
    expect(deps.setCached).toHaveBeenCalledTimes(1);
  });
});

describe('batcher 한도 멈춤', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** 첫 Gemini 요청만 429(retryAfterSec)로 실패하고, 나머지는 정상 */
  function limitedOnce(retryAfterSec?: number) {
    let calls = 0;
    return asStream(async function* (k, m, body) {
      if (calls++ === 0) throw new SummarizeError('rate-limited', retryAfterSec, 'gemini http 429');
      yield* answer(k, m, body);
    });
  }

  /** 첫 요청을 보내 한도에 걸리게 한다. */
  async function hitLimit(b: ReturnType<typeof createBatcher>) {
    const first = job(repo(90));
    b.submit(first.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    return first;
  }

  it('멈춤 기본값', () => {
    expect(RATE_LIMIT_PAUSE_DEFAULT_SEC).toBe(60);
  });

  it('키가 없으면 자동 요청은 paused(재시도 없음), 수동은 no-key', async () => {
    // 요청할 때 키가 없는 경우
    const deps = makeDeps({ getApiKey: vi.fn(async () => '') });
    const b = createBatcher(deps);
    const [auto, manual] = [job(repo(0)), job(repo(1), false)];
    [auto, manual].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(auto.events).toEqual([{ type: 'paused' }]);
    expect(manual.events).toEqual([{ type: 'error', kind: 'no-key' }]);
    expect(deps.stream).not.toHaveBeenCalled();

    // 보낼 때 키가 지워진 경우: 같은 레포에 붙은 자동·수동 요청도 각자 받는다
    let key = 'k';
    const deps2 = makeDeps({ getApiKey: vi.fn(async () => key) });
    const b2 = createBatcher(deps2);
    const [auto2, manual2, shared] = [job(repo(0)), job(repo(1), false), job(repo(1))];
    [auto2, manual2, shared].forEach((j) => b2.submit(j.job));
    await vi.advanceTimersByTimeAsync(0);
    key = '';
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(auto2.events).toEqual([{ type: 'paused' }]);
    expect(manual2.events).toEqual([{ type: 'error', kind: 'no-key' }]);
    expect(shared.events).toEqual([{ type: 'paused' }]);
    expect(deps2.loadContext).not.toHaveBeenCalled();
    expect(deps2.stream).not.toHaveBeenCalled();
  });

  it('429가 나면 대기 중이던 자동 요청은 paused와 남은 초', async () => {
    const gates = [gate(), gate()];
    let calls = 0;
    const deps = makeDeps({
      stream: asStream(async function* (k, m, body) {
        const n = calls++;
        if (n < 2) await gates[n]!.p;
        if (n === 0) throw new SummarizeError('rate-limited', 30, 'gemini http 429');
        yield* answer(k, m, body);
      }),
    });
    const b = createBatcher(deps);
    // 두 묶음이 자리를 모두 차지한다.
    const first = job(repo(0));
    b.submit(first.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    const second = job(repo(1));
    b.submit(second.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    // 자리가 없어 대기열에 남는다.
    const [a2, a3, m4, a4] = [job(repo(2)), job(repo(3)), job(repo(4), false), job(repo(4))];
    [a2, a3, m4, a4].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS * 5);
    expect(deps.stream).toHaveBeenCalledTimes(2);

    gates[0]!.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(first.events.at(-1)).toEqual({ type: 'error', kind: 'rate-limited', retryAfterSec: 30, detail: 'gemini http 429' });
    expect(a2.events).toEqual([{ type: 'paused', retryAfterSec: 30 }]);
    expect(a3.events).toEqual([{ type: 'paused', retryAfterSec: 30 }]);
    expect(a4.events).toEqual([{ type: 'paused', retryAfterSec: 30 }]);

    // 수동 요청은 멈춤과 상관없이 비는 자리로 나간다.
    expect(deps.stream).toHaveBeenCalledTimes(3);
    expect(refsIn(bodyOf(deps, 2))).toEqual(['o/r4']);
    expect(m4.events.at(-1)).toEqual(doneOf(repo(4)));
    expect(a4.events).toHaveLength(1);

    // 진행 중이던 묶음은 그대로 끝난다.
    gates[1]!.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.events.at(-1)).toEqual(doneOf(repo(1)));
  });

  it('멈춤 중 자동 요청은 바로 paused, 수동 요청은 보낸다', async () => {
    const deps = makeDeps({ stream: limitedOnce(30) });
    const b = createBatcher(deps);
    await hitLimit(b);
    await vi.advanceTimersByTimeAsync(10_500);

    const auto = job(repo(1));
    b.submit(auto.job);
    await vi.advanceTimersByTimeAsync(0);
    expect(auto.events).toEqual([{ type: 'paused', retryAfterSec: 20 }]);

    const manual = job(repo(2), false);
    b.submit(manual.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(manual.events.at(-1)).toEqual(doneOf(repo(2)));
    expect(deps.stream).toHaveBeenCalledTimes(2);
    expect(refsIn(bodyOf(deps, 1))).toEqual(['o/r2']);
    expect(auto.events).toHaveLength(1);
  });

  it('retryAfterSec이 없는 한도는 60초 멈춤', async () => {
    const deps = makeDeps({
      loadContext: vi.fn(async (ref: RepoRef) => {
        if (ref.name === 'r0') throw new SummarizeError('github-rate-limited', undefined, 'github http 403');
        return ctxOf(ref);
      }),
    });
    const b = createBatcher(deps);
    const first = job(repo(0));
    b.submit(first.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(first.events).toEqual([{ type: 'error', kind: 'github-rate-limited', detail: 'github http 403' }]);

    const auto = job(repo(1));
    b.submit(auto.job);
    await vi.advanceTimersByTimeAsync(0);
    expect(auto.events).toEqual([{ type: 'paused', retryAfterSec: 60 }]);
    expect(deps.loadContext).toHaveBeenCalledTimes(1);
  });

  it('시간이 지나면 다시 자동 요청을 보낸다', async () => {
    const deps = makeDeps({ stream: limitedOnce(30) });
    const b = createBatcher(deps);
    await hitLimit(b);
    await vi.advanceTimersByTimeAsync(30_000 - 1);
    const early = job(repo(1));
    b.submit(early.job);
    await vi.advanceTimersByTimeAsync(0);
    expect(early.events).toEqual([{ type: 'paused', retryAfterSec: 1 }]);

    await vi.advanceTimersByTimeAsync(1);
    const later = job(repo(1));
    b.submit(later.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(later.events.at(-1)).toEqual(doneOf(repo(1)));
    expect(deps.stream).toHaveBeenCalledTimes(2);
  });

  it('힌트와 언어를 README 받기와 캐시에 넘긴다', async () => {
    const deps = makeDeps({ getLocale: vi.fn(async () => 'en' as const) });
    const b = createBatcher(deps);
    const hint = { description: 'd', language: 'Go' };
    const a = repo(0);
    b.submit({ ...job(a).job, hint });
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(deps.loadContext).toHaveBeenCalledWith(a, hint);
    expect(deps.getCached).toHaveBeenCalledWith(a, MODEL, 'en');
  });
});

describe('batcher 경계', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('보낼 때 설정 읽기가 멈춰도 시간 제한으로 끝내고 자리를 비운다', async () => {
    let hang = false;
    const deps = makeDeps({ getModel: vi.fn(() => (hang ? new Promise<never>(() => {}) : Promise.resolve(MODEL))) });
    const b = createBatcher(deps);
    const ja = job(repo(0));
    b.submit(ja.job);
    await vi.advanceTimersByTimeAsync(0);
    hang = true;
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS + batchTimeoutMs(1));
    expect(ja.events).toEqual([{ type: 'error', kind: 'network', detail: `timeout ${batchTimeoutMs(1)}ms at github` }]);

    hang = false;
    const jc = job(repo(1));
    b.submit(jc.job);
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(jc.events.at(-1)).toEqual(doneOf(repo(1)));
  });

  it('확정 중인 레포의 마지막 요청이 끊겨도 남은 레포를 아무도 기다리지 않으면 Gemini 요청을 abort', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const g = gate();
    const cacheWrite = gate();
    let geminiSignal: AbortSignal | undefined;
    const deps = makeDeps({
      setCached: vi.fn(() => cacheWrite.p),
      stream: asStream(async function* (_k, _m, _b, signal) {
        geminiSignal = signal;
        yield `${separatorLine(a)}\n문제: ${summaryOf(a).problem}\n`;
        await g.p;
        yield `해결: ${summaryOf(a).solution}\n대상: ${summaryOf(a).audience}\n${separatorLine(c)}\n`;
        await untilAbort(signal);
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    jc.ctrl.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(geminiSignal!.aborted).toBe(false);

    // a 블록이 닫혀 캐시에 쓰는 중에 a의 마지막 요청도 끊긴다.
    g.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.setCached).toHaveBeenCalledWith(a, expect.anything());
    ja.ctrl.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(geminiSignal!.aborted).toBe(true);

    cacheWrite.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(ja.events.some((e) => e.type === 'done')).toBe(false);
    expect(jc.events.some((e) => e.type === 'error')).toBe(false);
  });

  it('스트림이 실패해도 그 전에 닫힌 블록은 done', async () => {
    const [a, c] = repos(2) as [RepoRef, RepoRef];
    const deps = makeDeps({
      stream: asStream(async function* () {
        // 다음 구분줄이 줄바꿈 없이 끝난 채로 실패한다(받는 중에는 구분줄 앞부분일 수 있어 미뤄 둔 줄).
        yield `${block(a)}${separatorLine(c)}`;
        throw new SummarizeError('unknown', undefined, 'gemini finish MAX_TOKENS');
      }),
    });
    const b = createBatcher(deps);
    const [ja, jc] = [job(a), job(c)];
    [ja, jc].forEach((j) => b.submit(j.job));
    await vi.advanceTimersByTimeAsync(BATCH_WINDOW_MS);
    expect(ja.events.at(-1)).toEqual(doneOf(a));
    expect(jc.events.at(-1)).toEqual({ type: 'error', kind: 'unknown', detail: 'gemini finish MAX_TOKENS' });
    expect(deps.setCached).toHaveBeenCalledTimes(1);
  });
});
