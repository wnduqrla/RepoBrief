import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  CACHE_MAX_ENTRIES,
  CACHE_TTL_MS,
  clearCache,
  countCached,
  getCached,
  getCachedRepoContext,
  REPO_CONTEXT_CACHE_MAX_ENTRIES,
  REPO_CONTEXT_CACHE_TTL_MS,
  setCached,
  setCachedRepoContext,
} from '@/lib/cache';
import type { Locale } from '@/lib/i18n';
import type { ModelId, RepoContext } from '@/lib/types';

const s = { problem: 'p', solution: 's', audience: 'a' };
const e = (createdAt: number, model: ModelId = 'gemini-3.1-flash-lite', locale: Locale = 'ko') => ({ summary: s, model, locale, lowInfo: false, createdAt });
const context = (owner: string, name: string): RepoContext => ({
  ref: { owner, name },
  description: 'description',
  topics: [],
  language: null,
  readme: 'readme',
  lowInfo: true,
});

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

  it('GitHub 컨텍스트는 설정과 무관하게 24시간 재사용한다', async () => {
    const ref = { owner: 'Foo', name: 'Bar' };
    await setCachedRepoContext(ref, context(ref.owner, ref.name), 1);
    expect(await getCachedRepoContext({ owner: 'foo', name: 'bar' }, 1 + REPO_CONTEXT_CACHE_TTL_MS)).toEqual(
      context(ref.owner, ref.name),
    );
    expect(await getCachedRepoContext(ref, 2 + REPO_CONTEXT_CACHE_TTL_MS)).toBeNull();
  });

  it('GitHub 컨텍스트 캐시는 100개를 넘으면 가장 오래된 것부터 지운다', async () => {
    for (let i = 0; i <= REPO_CONTEXT_CACHE_MAX_ENTRIES; i++) {
      await setCachedRepoContext({ owner: 'o', name: `r${i}` }, context('o', `r${i}`), i);
    }
    expect(await getCachedRepoContext({ owner: 'o', name: 'r0' }, 200)).toBeNull();
    expect(await getCachedRepoContext({ owner: 'o', name: 'r1' }, 200)).not.toBeNull();
    expect(await getCachedRepoContext({ owner: 'o', name: `r${REPO_CONTEXT_CACHE_MAX_ENTRIES}` }, 200)).not.toBeNull();
  });

  it('동시에 저장해도 GitHub 컨텍스트를 덮어쓰지 않는다', async () => {
    await Promise.all(
      ['a', 'b', 'c'].map((name) =>
        setCachedRepoContext({ owner: 'o', name }, context('o', name), 1),
      ),
    );
    for (const name of ['a', 'b', 'c']) {
      expect(await getCachedRepoContext({ owner: 'o', name }, 2)).toEqual(context('o', name));
    }
  });

  it('clearCache는 요약과 GitHub 컨텍스트를 모두 지운다', async () => {
    const ref = { owner: 'a', name: 'b' };
    await setCached(ref, e(1));
    await setCachedRepoContext(ref, context(ref.owner, ref.name), 1);
    await clearCache();
    expect(await getCached(ref, 'gemini-3.1-flash-lite', 'ko', 2)).toBeNull();
    expect(await getCachedRepoContext(ref, 2)).toBeNull();
  });
});
