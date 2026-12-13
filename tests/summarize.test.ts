import { describe, expect, it, vi } from 'vitest';
import type { CacheEntry } from '@/lib/cache';
import { SummarizeError } from '@/lib/errors';
import {
  BUSY_RETRY_DELAYS_MS,
  prefetchIfNeeded,
  SUMMARIZE_TIMEOUT_MS,
  toErrorEvent,
  type SummarizeDeps,
} from '@/lib/summarize';

const ref = { owner: 'o', name: 'r' };
const summary = { problem: 'A', solution: 'B', audience: 'C' };

type PrefetchDeps = Pick<SummarizeDeps, 'getApiKey' | 'getModel' | 'getLocale' | 'getCached'>;

function makeDeps(over: Partial<PrefetchDeps> = {}): PrefetchDeps {
  return {
    getApiKey: vi.fn(async () => 'k'),
    getModel: vi.fn(async () => 'gemini-3.1-flash-lite' as const),
    getLocale: vi.fn(async () => 'ko' as const),
    getCached: vi.fn(async () => null),
    ...over,
  };
}

describe('요약 상수', () => {
  it('시간 제한은 30초', () => {
    expect(SUMMARIZE_TIMEOUT_MS).toBe(30_000);
  });

  it('재시도 간격은 1초, 2초', () => {
    expect(BUSY_RETRY_DELAYS_MS).toEqual([1000, 2000]);
  });
});

describe('toErrorEvent', () => {
  it('SummarizeError의 kind·재시도 초·진단 정보를 그대로 전달', () => {
    expect(toErrorEvent(new SummarizeError('rate-limited', 12, 'gemini http 429'))).toEqual({
      type: 'error',
      kind: 'rate-limited',
      retryAfterSec: 12,
      detail: 'gemini http 429',
    });
    expect(toErrorEvent(new SummarizeError('private'))).toEqual({ type: 'error', kind: 'private' });
  });

  it('예상 못 한 예외는 unknown, 메시지를 진단 정보로', () => {
    expect(toErrorEvent(new Error('boom'))).toEqual({ type: 'error', kind: 'unknown', detail: 'Error: boom' });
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

  it('prefetchIfNeeded가 hint를 prefetch로 넘긴다', async () => {
    const prefetch = vi.fn();
    const hint = { description: 'd' };
    await prefetchIfNeeded(ref, makeDeps(), prefetch, hint);
    expect(prefetch).toHaveBeenCalledWith(ref, hint);
  });
});
