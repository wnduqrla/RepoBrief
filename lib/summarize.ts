import type { CacheEntry } from './cache';
import { SummarizeError } from './errors';
import { buildRequestBody, type GeminiRequestBody } from './prompt';
import { isCompleteSummary, parseSections } from './sections';
import type { ModelId, RepoContext, RepoRef, SummarizeEvent } from './types';

export interface SummarizeDeps {
  getApiKey(): Promise<string>;
  getModel(): Promise<ModelId>;
  loadContext(ref: RepoRef): Promise<RepoContext>;
  stream(apiKey: string, model: ModelId, body: GeminiRequestBody, signal: AbortSignal): AsyncIterable<string>;
  getCached(ref: RepoRef, model: ModelId): Promise<CacheEntry | null>;
  setCached(ref: RepoRef, entry: CacheEntry): Promise<void>;
  now(): number;
}

export async function summarize(
  ref: RepoRef,
  deps: SummarizeDeps,
  emit: (e: SummarizeEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const send = (e: SummarizeEvent) => {
    if (!signal.aborted) emit(e);
  };

  try {
    const apiKey = await deps.getApiKey();
    if (!apiKey) return send({ type: 'error', kind: 'no-key' });

    const model = await deps.getModel();
    const cached = await deps.getCached(ref, model);
    if (cached) {
      return send({ type: 'done', summary: cached.summary, model, lowInfo: cached.lowInfo, cached: true });
    }

    const ctx = await deps.loadContext(ref);
    if (signal.aborted) return;
    send({ type: 'start', model });

    let text = '';
    for await (const chunk of deps.stream(apiKey, model, buildRequestBody(ctx, model), signal)) {
      if (signal.aborted) return;
      text += chunk;
      send({ type: 'delta', text });
    }
    if (signal.aborted) return;

    const parsed = parseSections(text);
    if (!isCompleteSummary(parsed)) return send({ type: 'error', kind: 'unknown' });

    await deps.setCached(ref, { summary: parsed, model, lowInfo: ctx.lowInfo, createdAt: deps.now() });
    send({ type: 'done', summary: parsed, model, lowInfo: ctx.lowInfo, cached: false });
  } catch (e) {
    if (signal.aborted) return;
    if (e instanceof SummarizeError) {
      send(e.retryAfterSec === undefined
        ? { type: 'error', kind: e.kind }
        : { type: 'error', kind: e.kind, retryAfterSec: e.retryAfterSec });
      return;
    }
    send({ type: 'error', kind: 'unknown' });
  }
}
