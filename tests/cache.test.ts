import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { CACHE_MAX_ENTRIES, CACHE_TTL_MS, clearCache, countCached, getCached, setCached } from '@/lib/cache';
import type { Locale } from '@/lib/i18n';
import type { ModelId } from '@/lib/types';

const s = { problem: 'p', solution: 's', audience: 'a' };
const e = (createdAt: number, model: ModelId = 'gemini-3.1-flash-lite', locale: Locale = 'ko') => ({ summary: s, model, locale, lowInfo: false, createdAt });

describe('cache', () => {
  beforeEach(() => fakeBrowser.reset());

  it('대소문자가 달라도 같은 캐시', async () => {
    await setCached({ owner: 'Foo', name: 'Bar' }, e(0));
    expect(await getCached({ owner: 'foo', name: 'bar' }, 'gemini-3.1-flash-lite', 'ko', 1)).not.toBeNull();
  });

  it('7일이 지나면 없음', async () => {
    await setCached({ owner: 'a', name: 'b' }, e(0));
    expect(await getCached({ owner: 'a', name: 'b' }, 'gemini-3.1-flash-lite', 'ko', CACHE_TTL_MS + 1)).toBeNull();
  });

  it('7일 안이면 있음', async () => {
    await setCached({ owner: 'a', name: 'b' }, e(0));
    expect(await getCached({ owner: 'a', name: 'b' }, 'gemini-3.1-flash-lite', 'ko', CACHE_TTL_MS - 1)).toEqual(e(0));
  });

  it('모델이 다르면 없음', async () => {
    await setCached({ owner: 'a', name: 'b' }, e(0));
    expect(await getCached({ owner: 'a', name: 'b' }, 'gemini-3.8-flash', 'ko', 1)).toBeNull();
  });

  it('500개를 넘으면 가장 오래된 것부터 지운다', async () => {
    for (let i = 0; i <= CACHE_MAX_ENTRIES; i++) await setCached({ owner: 'o', name: `r${i}` }, e(i));
    expect(await getCached({ owner: 'o', name: 'r0' }, 'gemini-3.1-flash-lite', 'ko', 600)).toBeNull();
    expect(await getCached({ owner: 'o', name: 'r1' }, 'gemini-3.1-flash-lite', 'ko', 600)).not.toBeNull();
    expect(await getCached({ owner: 'o', name: `r${CACHE_MAX_ENTRIES}` }, 'gemini-3.1-flash-lite', 'ko', 600)).not.toBeNull();
  });

  it('clearCache 후 비어 있음', async () => {
    await setCached({ owner: 'a', name: 'b' }, e(0));
    await clearCache();
    expect(await getCached({ owner: 'a', name: 'b' }, 'gemini-3.1-flash-lite', 'ko', 1)).toBeNull();
  });

  it('countCached는 7일이 지나지 않은 요약 개수', async () => {
    expect(await countCached(0)).toBe(0);
    await setCached({ owner: 'a', name: 'b' }, e(0));
    await setCached({ owner: 'a', name: 'c' }, e(CACHE_TTL_MS));
    expect(await countCached(CACHE_TTL_MS + 1)).toBe(1);
  });

  it('언어가 다르면 없음', async () => {
    await setCached({ owner: 'a', name: 'b' }, e(0));
    expect(await getCached({ owner: 'a', name: 'b' }, 'gemini-3.1-flash-lite', 'en', 1)).toBeNull();
  });
});
