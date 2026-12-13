import type { PanelState } from '@/components/summary-panel';
import { parseSections } from '@/lib/sections';
import type { ErrorKind, ModelId, RepoHint, RepoRef, SummarizeEvent, SummarizeRequest } from '@/lib/types';

/** browser.runtime.Port 중 우리가 쓰는 부분 */
export interface PortLike {
  postMessage(msg: SummarizeRequest): void;
  onMessage: { addListener(cb: (e: SummarizeEvent) => void): void };
  onDisconnect: { addListener(cb: () => void): void };
  disconnect(): void;
}

export interface SummaryControllerOptions {
  ref: RepoRef;
  /** 레포 페이지에서 읽은 설명·언어 */
  hint?: RepoHint;
  connect(): PortLike;
  panel: { render(state: PanelState): void; setVisible(visible: boolean): void };
  button: { setExpanded(expanded: boolean): void };
  openOptions(): void;
  /** 지금 설정된 모델(백그라운드 응답 전 스켈레톤 머리줄용) */
  getModel(): ModelId;
  /** 자동 요청이 한도로 멈춰 박스를 조용히 접었다. retryAfterSec이 없으면 다시 시도하지 않는다. */
  onPaused?(retryAfterSec?: number): void;
  /** 자동으로 연 박스가 한도 오류를 받았다(오류는 박스에 그대로 보여 준다). 이 시간 뒤 자동 요약을 재개한다. */
  onRateLimited?(retryAfterSec: number): void;
}

/** 자동으로 연 박스가 받으면 자동 요약 재개를 예약하는 한도 오류 */
const LIMIT_ERRORS: ReadonlySet<ErrorKind> = new Set(['rate-limited', 'github-rate-limited']);
/** 한도 오류에 재시도 시각이 없을 때(raw 한도 등) 기다리는 시간. `lib/batcher.ts`의 RATE_LIMIT_PAUSE_DEFAULT_SEC와 같다(백그라운드 코드를 content 번들에 끌어오지 않으려고 따로 둔다). */
const DEFAULT_PAUSE_SEC = 60;

/** 요약 버튼 하나의 열기·닫기와 백그라운드 이벤트 → 박스 상태 변환을 맡는다. */
export function createSummaryController(o: SummaryControllerOptions): {
  toggle(): void;
  /** 닫혀 있을 때만 연다. auto면 화면에 보여서 자동으로 연 요청이다. */
  open(opts?: { auto?: boolean }): void;
} {
  let port: PortLike | null = null;
  let open = false;

  function errorState(kind: Extract<SummarizeEvent, { type: 'error' }>['kind'], retryAfterSec?: number): PanelState {
    return {
      status: 'error',
      kind,
      retryAfterSec,
      // 다시 시도는 사용자가 누른 것이므로 직접 요청으로 보낸다.
      onRetry: () => {
        close();
        start(false);
      },
      onOpenOptions: o.openOptions,
    };
  }

  function finish(p: PortLike) {
    if (port === p) port = null;
    p.disconnect();
  }

  /** 박스를 오류 없이 접고 자동 요약 쪽에 멈춤을 알린다. */
  function pause(retryAfterSec?: number) {
    close();
    o.onPaused?.(retryAfterSec);
  }

  function start(auto: boolean) {
    open = true;
    o.button.setExpanded(true);
    o.panel.setVisible(true);
    let model = o.getModel();
    // 백그라운드가 GitHub에서 README를 받는 동안에도 빈 박스 대신 스켈레톤을 보여준다.
    o.panel.render({ status: 'loading', model });

    let p: PortLike;
    try {
      p = o.connect();
    } catch {
      o.panel.render(errorState('unknown'));
      return;
    }
    port = p;

    p.onMessage.addListener((e) => {
      if (port !== p) return;
      switch (e.type) {
        case 'start':
          model = e.model;
          o.panel.render({ status: 'loading', model });
          break;
        case 'delta':
          o.panel.render({ status: 'streaming', model, partial: parseSections(e.text) });
          break;
        case 'done':
          o.panel.render({ status: 'done', model: e.model, summary: e.summary, lowInfo: e.lowInfo });
          finish(p);
          break;
        case 'paused':
          pause(e.retryAfterSec);
          break;
        case 'error':
          // 원인을 콘솔에 남겨 버그 제보·디버깅에 쓴다(키 같은 민감 정보는 detail에 들어가지 않는다).
          // warn이 아니라 info: 크롬 확장 '오류' 페이지에 쌓여 사용자가 놀라지 않게.
          if (e.detail) console.info(`[RepoBrief] ${o.ref.owner}/${o.ref.name} 요약 실패:`, e.kind, e.detail);
          o.panel.render(errorState(e.kind, e.retryAfterSec));
          finish(p);
          // 자동으로 연 박스도 한도 오류는 지금처럼 보여 주고, 한도가 풀리면 나머지 카드의 자동 요약을 재개한다.
          if (auto && LIMIT_ERRORS.has(e.kind)) o.onRateLimited?.(e.retryAfterSec ?? DEFAULT_PAUSE_SEC);
          break;
      }
    });
    // 서비스 워커가 내려가거나 확장이 다시 로드되면 스켈레톤에 멈추지 않도록 오류로 끝낸다.
    p.onDisconnect.addListener(() => {
      if (port !== p) return;
      port = null;
      o.panel.render(errorState('network'));
    });
    p.postMessage({ type: 'summarize', ref: o.ref, hint: o.hint, ...(auto && { auto: true }) });
  }

  function close() {
    open = false;
    const p = port;
    port = null;
    p?.disconnect();
    o.button.setExpanded(false);
    o.panel.setVisible(false);
  }

  return {
    toggle() {
      if (open) close();
      else start(false);
    },
    open(opts) {
      if (!open) start(opts?.auto === true);
    },
  };
}
