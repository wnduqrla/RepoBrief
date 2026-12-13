import type { CacheEntry } from './cache';
import { SummarizeError } from './errors';
import type { Locale } from './i18n';
import type { GeminiRequestBody } from './prompt';
import type { ModelId, RepoContext, RepoHint, RepoRef, Summary, SummarizeEvent } from './types';

/** 요약 한 번에 허용하는 최대 시간. 넘으면 network 오류로 끝낸다. */
export const SUMMARIZE_TIMEOUT_MS = 30_000;

/** Gemini 과부하(busy)일 때, 아직 받은 글자가 없으면 이 간격으로 다시 요청한다. 429(한도 초과)는 다시 하지 않는다. */
export const BUSY_RETRY_DELAYS_MS = [1000, 2000];

/** signal이 abort되면 기다리던 promise를 버리고 AbortError로 끝낸다(응답이 오지 않는 요청 대비). */
export function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('aborted', 'AbortError'));
    const onAbort = () => reject(new DOMException('aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** 형식이 빠진 요약의 진단 정보. 어떤 항목이 빠졌는지와 글자 수를 남긴다. */
export function parseFailure(parsed: Partial<Summary>, text: string): SummarizeEvent {
  const missing = (['problem', 'solution', 'audience'] as const).filter((k) => !parsed[k]);
  return { type: 'error', kind: 'unknown', detail: `parse: missing ${missing.join(',')} (len ${text.length})` };
}

/** 던져진 오류를 사용자에게 보낼 error 이벤트로 바꾼다. */
export function toErrorEvent(e: unknown): SummarizeEvent {
  if (e instanceof SummarizeError) {
    return {
      type: 'error',
      kind: e.kind,
      ...(e.retryAfterSec !== undefined && { retryAfterSec: e.retryAfterSec }),
      ...(e.detail && { detail: e.detail }),
    };
  }
  return { type: 'error', kind: 'unknown', detail: String(e).slice(0, 200) };
}

export interface SummarizeDeps {
  getApiKey(): Promise<string>;
  getModel(): Promise<ModelId>;
  getLocale(): Promise<Locale>;
  loadContext(ref: RepoRef, hint?: RepoHint): Promise<RepoContext>;
  stream(apiKey: string, model: ModelId, body: GeminiRequestBody, signal: AbortSignal): AsyncIterable<string>;
  getCached(ref: RepoRef, model: ModelId, locale: Locale): Promise<CacheEntry | null>;
  setCached(ref: RepoRef, entry: CacheEntry): Promise<void>;
  now(): number;
}

/** 마우스를 올렸을 때 README를 미리 받는다. 키가 없거나 이미 캐시에 있으면 GitHub 요청을 아낀다. */
export async function prefetchIfNeeded(
  ref: RepoRef,
  deps: Pick<SummarizeDeps, 'getApiKey' | 'getModel' | 'getLocale' | 'getCached'>,
  prefetch: (ref: RepoRef, hint?: RepoHint) => void,
  hint?: RepoHint,
): Promise<void> {
  if (!(await deps.getApiKey())) return;
  if (await deps.getCached(ref, await deps.getModel(), await deps.getLocale())) return;
  prefetch(ref, hint);
}
