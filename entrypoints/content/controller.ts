import type { PanelState } from '@/components/summary-panel';
import { parseSections } from '@/lib/sections';
import type { ModelId, RepoHint, RepoRef, SummarizeEvent, SummarizeRequest } from '@/lib/types';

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
}

/** 요약 버튼 하나의 열기·닫기와 백그라운드 이벤트 → 박스 상태 변환을 맡는다. */
export function createSummaryController(o: SummaryControllerOptions): { toggle(): void } {
  let port: PortLike | null = null;
  let open = false;

  function errorState(kind: Extract<SummarizeEvent, { type: 'error' }>['kind'], retryAfterSec?: number): PanelState {
    return {
      status: 'error',
      kind,
      retryAfterSec,
      onRetry: () => {
        close();
        start();
      },
      onOpenOptions: o.openOptions,
    };
  }

  function finish(p: PortLike) {
    if (port === p) port = null;
    p.disconnect();
  }

  function start() {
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
        case 'error':
          // 원인을 콘솔에 남겨 버그 제보·디버깅에 쓴다(키 같은 민감 정보는 detail에 들어가지 않는다).
          // warn이 아니라 info: 크롬 확장 '오류' 페이지에 쌓여 사용자가 놀라지 않게.
          if (e.detail) console.info(`[RepoBrief] ${o.ref.owner}/${o.ref.name} 요약 실패:`, e.kind, e.detail);
          o.panel.render(errorState(e.kind, e.retryAfterSec));
          finish(p);
          break;
      }
    });
    // 서비스 워커가 내려가거나 확장이 다시 로드되면 스켈레톤에 멈추지 않도록 오류로 끝낸다.
    p.onDisconnect.addListener(() => {
      if (port !== p) return;
      port = null;
      o.panel.render(errorState('network'));
    });
    p.postMessage({ type: 'summarize', ref: o.ref, hint: o.hint });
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
      else start();
    },
  };
}
