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
  /** 사용자가 버튼을 눌러 박스를 열었다(자동 요약이 이 레포를 다시 열지 않게). */
  onUserOpen?(): void;
  /** 자동으로 연 박스가 잘못된 키 오류를 받았다(오류는 박스에 그대로 보여 준다). 키 없음처럼 자동 요약을 멈춘다. */
  onInvalidKey?(): void;
}

/** 자동으로 연 박스가 받으면 자동 요약 재개를 예약하는 한도 오류 */
const LIMIT_ERRORS: ReadonlySet<ErrorKind> = new Set(['rate-limited', 'github-rate-limited']);
/** 한도 오류에 재시도 시각이 없을 때(raw 한도 등) 기다리는 시간. `lib/batcher.ts`의 RATE_LIMIT_PAUSE_DEFAULT_SEC와 같다(백그라운드 코드를 content 번들에 끌어오지 않으려고 따로 둔다). */
const DEFAULT_PAUSE_SEC = 60;

/**
 * 요약 버튼 하나의 열기·닫기와 백그라운드 이벤트 → 박스 상태 변환을 맡는다.
 * 자동으로 연 요청은 요약이 실제로 시작될 때(`start`·`delta`·`done`) 또는 오류가 올 때까지 박스를 펼치지 않는다.
 * 그래야 키가 없거나 한도로 멈춰 `paused`가 오는 카드가 열렸다 닫히며 깜빡이지 않는다.
 */
export function createSummaryController(o: SummaryControllerOptions): {
  toggle(): void;
  /** 닫혀 있을 때만 연다. auto면 화면에 보여서 자동으로 연 요청이다. */
  open(opts?: { auto?: boolean }): void;
  /** 카드가 사라졌다: 진행 중인 요청을 그리지 않고 끊는다. 끝나지 않은 자동 요청이었으면 true. */
  dispose(): boolean;
} {
  let port: PortLike | null = null;
  /** 요청이 진행 중이거나 박스가 펼쳐져 있다 */
  let open = false;
  /** 박스가 펼쳐져 있다 */
  let shown = false;
  /** 지금 요청을 auto로 보냈다 */
  let sentAuto = false;
  /** auto로 보냈고 사용자가 아직 손대지 않았다 */
  let auto = false;
  let model: ModelId = o.getModel();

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

  /** 박스를 펼치고 그린다. */
  function render(state: PanelState) {
    if (!shown) {
      shown = true;
      o.button.setExpanded(true);
      o.panel.setVisible(true);
    }
    o.panel.render(state);
  }

  function finish(p: PortLike) {
    if (port === p) port = null;
    p.disconnect();
  }

  /** 박스를 오류 없이 접고(펼친 적이 없으면 아무것도 보이지 않는다) 자동 요약 쪽에 멈춤을 알린다. */
  function pause(retryAfterSec?: number) {
    close();
    o.onPaused?.(retryAfterSec);
  }

  function start(isAuto: boolean) {
    open = true;
    sentAuto = auto = isAuto;
    model = o.getModel();
    // 직접 연 박스는 백그라운드가 GitHub에서 README를 받는 동안에도 빈 박스 대신 스켈레톤을 보여준다.
    if (!isAuto) render({ status: 'loading', model });

    let p: PortLike;
    try {
      p = o.connect();
    } catch {
      render(errorState('unknown'));
      return;
    }
    port = p;

    p.onMessage.addListener((e) => {
      if (port !== p) return;
      switch (e.type) {
        case 'start':
          model = e.model;
          render({ status: 'loading', model });
          break;
        case 'delta':
          render({ status: 'streaming', model, partial: parseSections(e.text) });
          break;
        case 'done':
          render({ status: 'done', model: e.model, summary: e.summary, lowInfo: e.lowInfo });
          finish(p);
          break;
        case 'paused':
          if (sentAuto && !auto) {
            // 숨은 자동 요청을 사용자가 눌러 펼쳤다: 멈춤과 상관없는 직접 요청으로 다시 보낸다.
            close();
            start(false);
          } else {
            pause(e.retryAfterSec);
          }
          break;
        case 'error':
          // 원인을 콘솔에 남겨 버그 제보·디버깅에 쓴다(키 같은 민감 정보는 detail에 들어가지 않는다).
          // warn이 아니라 info: 크롬 확장 '오류' 페이지에 쌓여 사용자가 놀라지 않게.
          if (e.detail) console.info(`[RepoBrief] ${o.ref.owner}/${o.ref.name} 요약 실패:`, e.kind, e.detail);
          render(errorState(e.kind, e.retryAfterSec));
          finish(p);
          // 자동으로 연 박스도 한도 오류는 지금처럼 보여 주고, 한도가 풀리면 나머지 카드의 자동 요약을 재개한다.
          if (sentAuto && LIMIT_ERRORS.has(e.kind)) o.onRateLimited?.(e.retryAfterSec ?? DEFAULT_PAUSE_SEC);
          // 키가 잘못됐으면 다른 카드도 같은 오류를 받을 테니 자동 요약을 멈춘다.
          if (sentAuto && e.kind === 'invalid-key') o.onInvalidKey?.();
          break;
      }
    });
    // 서비스 워커가 내려가거나 확장이 다시 로드되면 스켈레톤에 멈추지 않도록 오류로 끝낸다.
    p.onDisconnect.addListener(() => {
      if (port !== p) return;
      port = null;
      // 아직 아무것도 보이지 않은 자동 요청은 조용히 접는다. 자동 요약은 이 레포를 연 것으로 기억해 되풀이하지 않는다.
      if (auto && !shown) return close();
      render(errorState('network'));
    });
    p.postMessage({ type: 'summarize', ref: o.ref, hint: o.hint, ...(isAuto && { auto: true }) });
  }

  function close() {
    open = false;
    auto = sentAuto = false;
    const p = port;
    port = null;
    p?.disconnect();
    if (!shown) return;
    shown = false;
    o.button.setExpanded(false);
    o.panel.setVisible(false);
  }

  return {
    toggle() {
      if (open && shown) return close();
      o.onUserOpen?.();
      if (!open) return start(false);
      // 숨은 채 진행 중인 자동 요청: 새로 보내지 않고 펼쳐서 이어 받는다.
      auto = false;
      render({ status: 'loading', model });
    },
    open(opts) {
      if (!open) start(opts?.auto === true);
    },
    dispose() {
      const unfinishedAuto = port !== null && auto;
      open = false;
      auto = sentAuto = false;
      const p = port;
      port = null;
      p?.disconnect();
      return unfinishedAuto;
    },
  };
}
