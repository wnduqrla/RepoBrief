import { cacheKey } from './cache';
import { SummarizeError } from './errors';
import type { Locale } from './i18n';
import { buildRequestBody } from './prompt';
import { isCompleteSummary, parseSections, splitBlocks, type RepoBlock } from './sections';
import {
  BUSY_RETRY_DELAYS_MS,
  parseFailure,
  sleep,
  SUMMARIZE_TIMEOUT_MS,
  toErrorEvent,
  untilAborted,
  type SummarizeDeps,
} from './summarize';
import type { ModelId, RepoContext, RepoHint, RepoRef, SummarizeEvent } from './types';

/** 첫 요청 후 이만큼 더 모아서 한 묶음으로 보낸다. */
export const BATCH_WINDOW_MS = 200;
/** 한 묶음에 넣는 최대 레포 수. 차면 기다리지 않고 보낸다. */
export const BATCH_MAX = 6;
/** 동시에 진행하는 묶음(Gemini 요청) 수. */
export const BATCH_CONCURRENCY = 2;
/** 레포가 많을수록 응답이 길어지니 시간 제한도 늘린다. */
export const batchTimeoutMs = (n: number) => SUMMARIZE_TIMEOUT_MS + 5_000 * (n - 1);
/** 한도 오류에 다시 시도할 시간이 없으면 자동 요청을 이만큼 멈춘다. */
export const RATE_LIMIT_PAUSE_DEFAULT_SEC = 60;

export interface BatchJob {
  ref: RepoRef;
  hint?: RepoHint;
  auto: boolean;
  emit(e: SummarizeEvent): void;
  signal: AbortSignal;
}

interface Listener {
  emit(e: SummarizeEvent): void;
  signal: AbortSignal;
  auto: boolean;
  off(): void;
}

/** 레포 하나의 요약 작업. 같은 레포 요청은 모두 이 작업에 붙는다. */
interface Entry {
  ref: RepoRef;
  key: string;
  hint?: RepoHint;
  listeners: Set<Listener>;
  /** 보낸 묶음. 대기 중이면 없다. */
  batch?: Batch;
  /** start를 보냈으면 그 모델. 나중에 붙은 요청에 다시 보낸다. */
  model?: ModelId;
  /** 지금까지 받은 이 레포 블록 텍스트 */
  text: string;
  /** 결과(done/error)가 정해졌다. */
  settled: boolean;
}

interface Batch {
  entries: Entry[];
  ctrl: AbortController;
}

const stopped = () => new DOMException('stopped', 'AbortError');

const closedOnly = (blocks: Map<string, RepoBlock>) => new Map([...blocks].filter(([, b]) => b.closed));

const isRateLimit = (e: unknown): e is SummarizeError =>
  e instanceof SummarizeError && (e.kind === 'rate-limited' || e.kind === 'github-rate-limited');

/** 받는 중인 마지막 줄이 구분줄(`=== o/r ===`, `### === o/r ===`)의 앞부분일 수 있으면 그 줄이 끝날 때까지 나누지 않는다. */
function settledText(text: string): string {
  const lineStart = text.lastIndexOf('\n') + 1;
  return /^[\s*#]*=|^[\s*#]*$/.test(text.slice(lineStart)) ? text.slice(0, lineStart) : text;
}

export function createBatcher(deps: SummarizeDeps): { submit(job: BatchJob): void } {
  /** 대기·진행 중인 작업 (cacheKey → 작업) */
  const entries = new Map<string, Entry>();
  const queue: Entry[] = [];
  let active = 0;
  let windowTimer: ReturnType<typeof setTimeout> | undefined;
  let windowOver = false;
  /** 이 시각(deps.now 기준)까지 자동 요청을 보내지 않는다. */
  let pausedUntil = 0;
  const isPaused = () => deps.now() < pausedUntil;
  const pausedEvent = (): SummarizeEvent => ({ type: 'paused', retryAfterSec: Math.ceil((pausedUntil - deps.now()) / 1000) });

  const sendTo = (l: Pick<Listener, 'emit' | 'signal'>, e: SummarizeEvent) => {
    if (l.signal.aborted) return;
    try {
      l.emit(e);
    } catch {
      // 상대가 이미 연결을 끊었으면 보낼 곳이 없다.
    }
  };
  const send = (entry: Entry, e: SummarizeEvent) => entry.listeners.forEach((l) => sendTo(l, e));

  /** 결과를 보내고(없으면 조용히) 작업을 정리한다. */
  function finish(entry: Entry, e?: SummarizeEvent) {
    entry.settled = true;
    if (e) send(entry, e);
    entry.listeners.forEach((l) => l.off());
    entry.listeners.clear();
    if (entries.get(entry.key) === entry) entries.delete(entry.key);
  }

  /** 자동 요청에만 e를 보내고 떼어 낸다. 같은 레포의 수동 요청은 그대로 둔다. */
  function dropAuto(entry: Entry, e: SummarizeEvent) {
    for (const l of entry.listeners) {
      if (!l.auto) continue;
      sendTo(l, e);
      l.off();
      entry.listeners.delete(l);
    }
  }

  /** 한도에 걸렸다: 그동안 자동 요청을 멈추고, 대기 중인 자동 요청은 paused로 뺀다. */
  function pause(retryAfterSec = RATE_LIMIT_PAUSE_DEFAULT_SEC) {
    pausedUntil = Math.max(pausedUntil, deps.now() + retryAfterSec * 1000);
    if (!isPaused()) return;
    const e = pausedEvent();
    for (const entry of [...queue]) {
      dropAuto(entry, e);
      if (entry.listeners.size) continue;
      const i = queue.indexOf(entry);
      if (i >= 0) queue.splice(i, 1);
      entries.delete(entry.key);
    }
    pump();
  }

  function attach(entry: Entry, job: BatchJob) {
    const onAbort = () => detach(entry, l);
    const l: Listener = {
      emit: job.emit,
      signal: job.signal,
      auto: job.auto,
      off: () => job.signal.removeEventListener('abort', onAbort),
    };
    job.signal.addEventListener('abort', onAbort, { once: true });
    entry.listeners.add(l);
    return l;
  }

  function detach(entry: Entry, l: Listener) {
    entry.listeners.delete(l);
    if (entry.listeners.size) return;
    const batch = entry.batch;
    if (!batch) {
      // 아직 대기 중이면 묶음에서 뺀다.
      const i = queue.indexOf(entry);
      if (i >= 0) queue.splice(i, 1);
      entries.delete(entry.key);
      pump();
      return;
    }
    // 진행 중이면 이 레포 이벤트만 끊는다. 결과는 계속 받아 캐시에 저장한다.
    // 묶음에서 아직 안 끝난 레포를 아무도 기다리지 않으면 Gemini 요청을 멈춘다.
    // 이 레포가 이미 확정(캐시 저장 중)이어도 나머지 레포를 보고 판단한다.
    const pending = batch.entries.filter((e) => !e.settled);
    if (pending.every((e) => e.listeners.size === 0)) {
      pending.forEach((e) => entries.get(e.key) === e && entries.delete(e.key));
      batch.ctrl.abort();
    }
  }

  /** 보낼 수 있는 묶음을 보내고, 남은 대기열에는 모으기 타이머를 건다. */
  function pump() {
    while (active < BATCH_CONCURRENCY && queue.length && (windowOver || queue.length >= BATCH_MAX)) {
      void run(queue.splice(0, BATCH_MAX));
    }
    if (!queue.length) {
      clearTimeout(windowTimer);
      windowTimer = undefined;
      windowOver = false;
    } else if (!windowOver && !windowTimer) {
      windowTimer = setTimeout(() => {
        windowTimer = undefined;
        windowOver = true;
        pump();
      }, BATCH_WINDOW_MS);
    }
  }

  async function submit(job: BatchJob) {
    try {
      const apiKey = await deps.getApiKey();
      // 자동 요청은 키가 없으면 조용히 멈춘다(다시 시도하지 않음). 수동 요청은 키 설정을 안내한다.
      if (!apiKey) return sendTo(job, job.auto ? { type: 'paused' } : { type: 'error', kind: 'no-key' });
      const model = await deps.getModel();
      const cached = await deps.getCached(job.ref, model, await deps.getLocale());
      if (cached) {
        return sendTo(job, { type: 'done', summary: cached.summary, model, lowInfo: cached.lowInfo, cached: true });
      }
    } catch (e) {
      return sendTo(job, toErrorEvent(e));
    }
    if (job.signal.aborted) return;
    // 한도로 멈춘 동안 자동 요청은 보내지 않는다. 캐시는 위에서 이미 확인했다.
    if (job.auto && isPaused()) return sendTo(job, pausedEvent());

    const key = cacheKey(job.ref);
    const existing = entries.get(key);
    if (existing) {
      // 같은 레포가 대기·진행 중이면 그 결과를 함께 받는다. 진행 중이면 지금까지의 내용을 바로 보낸다.
      existing.hint ??= job.hint;
      const l = attach(existing, job);
      if (existing.model) {
        sendTo(l, { type: 'start', model: existing.model });
        if (existing.text) sendTo(l, { type: 'delta', text: existing.text });
      }
      return;
    }
    const entry: Entry = { ref: job.ref, key, hint: job.hint, listeners: new Set(), text: '', settled: false };
    entries.set(key, entry);
    attach(entry, job);
    queue.push(entry);
    pump();
  }

  async function run(list: Entry[]) {
    active++;
    const ctrl = new AbortController();
    const batch: Batch = { entries: list, ctrl };
    list.forEach((e) => (e.batch = batch));
    const timeoutMs = batchTimeoutMs(list.length);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, timeoutMs);
    // 시간 초과 때 어디서 멈췄는지 진단 정보로 남긴다.
    let stage: 'github' | 'gemini-wait' | 'gemini-stream' | 'retry-wait' = 'github';
    let text = '';
    const timeoutDetail = () =>
      `timeout ${timeoutMs}ms at ${stage === 'gemini-stream' ? `${stage} (${text.length} chars)` : stage}`;

    try {
      // 모델·언어는 보낼 때 읽는다.
      // 저장소 읽기가 멈춰도 시간 제한 안에 자리를 비우도록 묶음 signal에 묶는다.
      const apiKey = await untilAborted(deps.getApiKey(), ctrl.signal);
      if (!apiKey) {
        return list.forEach((e) => {
          dropAuto(e, { type: 'paused' });
          finish(e, { type: 'error', kind: 'no-key' });
        });
      }
      const model = await untilAborted(deps.getModel(), ctrl.signal);
      const locale = await untilAborted(deps.getLocale(), ctrl.signal);

      const loaded = await Promise.all(
        list.map((e) =>
          untilAborted(deps.loadContext(e.ref, e.hint), ctrl.signal).catch((err: unknown) => {
            // README를 못 받은 레포는 그 레포에만 오류를 보내고 묶음에서 뺀다.
            if (!ctrl.signal.aborted) {
              finish(e, toErrorEvent(err));
              if (isRateLimit(err)) pause(err.retryAfterSec);
            }
            return null;
          }),
        ),
      );
      if (ctrl.signal.aborted) throw stopped();
      const live = list.flatMap((e, i) => (loaded[i] && !e.settled ? [{ entry: e, ctx: loaded[i] }] : []));
      if (!live.length) return;

      for (const { entry } of live) {
        entry.model = model;
        send(entry, { type: 'start', model });
      }
      const refs = live.map((x) => x.entry.ref);
      const body = buildRequestBody(live.map((x) => x.ctx), model, locale);

      /** 블록이 바뀐 레포에만 delta, 닫힌 블록(끝이면 전부)은 확정한다. */
      const distribute = async (blocks: Map<string, RepoBlock>, ended: boolean) => {
        for (const { entry, ctx } of live) {
          if (entry.settled) continue;
          const b = blocks.get(entry.key);
          if (!b) {
            if (ended) finish(entry, { type: 'error', kind: 'unknown', detail: 'batch: missing block' });
            continue;
          }
          if (b.text !== entry.text) {
            entry.text = b.text;
            send(entry, { type: 'delta', text: b.text });
          }
          if (b.closed || ended) await settle(entry, ctx, model, locale);
        }
      };

      for (let attempt = 0; ; attempt++) {
        try {
          stage = 'gemini-wait';
          for await (const chunk of deps.stream(apiKey, model, body, ctrl.signal)) {
            stage = 'gemini-stream';
            if (ctrl.signal.aborted) throw stopped();
            text += chunk;
            await distribute(splitBlocks(settledText(text), refs), false);
          }
          break;
        } catch (e) {
          const retryable =
            e instanceof SummarizeError && e.kind === 'busy' && text === '' && attempt < BUSY_RETRY_DELAYS_MS.length;
          if (!retryable) {
            // 실패 전에 닫힌 블록은 확정한다. 받는 중이라 미뤄 둔 마지막 구분줄까지 본다.
            await distribute(closedOnly(splitBlocks(text, refs)), false);
            throw e;
          }
          stage = 'retry-wait';
          await sleep(BUSY_RETRY_DELAYS_MS[attempt]!, ctrl.signal);
        }
      }
      if (ctrl.signal.aborted) throw stopped();
      // 정상 종료(STOP): 마지막 블록도 확정하고, 블록이 없던 레포는 오류.
      await distribute(splitBlocks(text, refs), true);
    } catch (e) {
      // 아직 확정 안 된 레포에만 오류. 모두 끊겨서 멈춘 경우는 조용히 끝낸다.
      let event: SummarizeEvent | undefined;
      if (timedOut) {
        event = { type: 'error', kind: 'network', detail: timeoutDetail() };
      } else if (!ctrl.signal.aborted) {
        event = toErrorEvent(e);
      }
      list.filter((x) => !x.settled).forEach((x) => finish(x, event));
      if (!ctrl.signal.aborted && isRateLimit(e)) pause(e.retryAfterSec);
    } finally {
      clearTimeout(timer);
      active--;
      pump();
    }
  }

  /** 레포 블록 하나를 확정한다: 완성이면 캐시 저장 후 done, 아니면 그 레포만 오류. */
  async function settle(entry: Entry, ctx: RepoContext, model: ModelId, locale: Locale) {
    entry.settled = true;
    const parsed = parseSections(entry.text);
    if (!isCompleteSummary(parsed)) return finish(entry, parseFailure(parsed, entry.text));
    try {
      await deps.setCached(entry.ref, { summary: parsed, model, locale, lowInfo: ctx.lowInfo, createdAt: deps.now() });
    } catch (e) {
      return finish(entry, toErrorEvent(e));
    }
    finish(entry, { type: 'done', summary: parsed, model, lowInfo: ctx.lowInfo, cached: false });
  }

  return { submit: (job) => void submit(job) };
}
