import { storage } from 'wxt/utils/storage';
import type { Locale } from './i18n';
import type { ModelId, RepoContext, RepoRef, Summary } from './types';

export const CACHE_TTL_MS = 604_800_000;
export const CACHE_MAX_ENTRIES = 500;
export const REPO_CONTEXT_CACHE_TTL_MS = 86_400_000;
export const REPO_CONTEXT_CACHE_MAX_ENTRIES = 100;

export interface CacheEntry {
  summary: Summary;
  model: ModelId;
  /** 요약 출력 언어. 언어가 바뀌면 다시 요약한다. */
  locale: Locale;
  lowInfo: boolean;
  createdAt: number;
}

interface RepoContextCacheEntry {
  context: RepoContext;
  fetchedAt: number;
}

const cacheItem = storage.defineItem<Record<string, CacheEntry>>('local:summaryCache', {
  fallback: {},
});
const repoContextCacheItem = storage.defineItem<Record<string, RepoContextCacheEntry>>('local:repoContextCache', {
  fallback: {},
});

let repoContextCacheWrite = Promise.resolve();

export function cacheKey(ref: RepoRef): string {
  return `${ref.owner}/${ref.name}`.toLowerCase();
}

export async function getCached(
  ref: RepoRef,
  model: ModelId,
  locale: Locale,
  now: number = Date.now(),
): Promise<CacheEntry | null> {
  const entry = (await cacheItem.getValue())[cacheKey(ref)];
  if (!entry) return null;
  if (entry.model !== model || entry.locale !== locale) return null;
  if (now - entry.createdAt > CACHE_TTL_MS) return null;
  return entry;
}

export async function setCached(ref: RepoRef, entry: CacheEntry): Promise<void> {
  const all = { ...(await cacheItem.getValue()), [cacheKey(ref)]: entry };
  const keys = Object.keys(all);
  if (keys.length > CACHE_MAX_ENTRIES) {
    keys
      .sort((a, b) => all[a]!.createdAt - all[b]!.createdAt)
      .slice(0, keys.length - CACHE_MAX_ENTRIES)
      .forEach((k) => delete all[k]);
  }
  await cacheItem.setValue(all);
}

export async function getCachedRepoContext(
  ref: RepoRef,
  now: number = Date.now(),
): Promise<RepoContext | null> {
  const entry = (await repoContextCacheItem.getValue())[cacheKey(ref)];
  if (!entry || now - entry.fetchedAt > REPO_CONTEXT_CACHE_TTL_MS) return null;
  return entry.context;
}

export async function setCachedRepoContext(
  ref: RepoRef,
  context: RepoContext,
  now: number = Date.now(),
): Promise<void> {
  const write = repoContextCacheWrite.catch(() => {}).then(async () => {
    const all = { ...(await repoContextCacheItem.getValue()), [cacheKey(ref)]: { context, fetchedAt: now } };
    const keys = Object.keys(all);
    if (keys.length > REPO_CONTEXT_CACHE_MAX_ENTRIES) {
      keys
        .sort((a, b) => all[a]!.fetchedAt - all[b]!.fetchedAt)
        .slice(0, keys.length - REPO_CONTEXT_CACHE_MAX_ENTRIES)
        .forEach((k) => delete all[k]);
    }
    await repoContextCacheItem.setValue(all);
  });
  repoContextCacheWrite = write.catch(() => {});
  await write;
}

/** 아직 유효한(7일이 지나지 않은) 요약 개수. 설정 화면 표시용. */
export async function countCached(now: number = Date.now()): Promise<number> {
  const all = await cacheItem.getValue();
  return Object.values(all).filter((e) => now - e.createdAt <= CACHE_TTL_MS).length;
}

export async function clearCache(): Promise<void> {
  await Promise.all([cacheItem.removeValue(), repoContextCacheItem.removeValue()]);
}
