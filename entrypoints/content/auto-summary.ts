/** 요소가 화면에 보이는지 알려 준다. 실제 구현은 index.ts의 IntersectionObserver. */
export interface VisibilityWatcher {
  /** onRemoved: 요소가 문서에서 빠져(SPA 이동 등) 관찰을 끝냈다. */
  watch(el: Element, cb: (visible: boolean) => void, onRemoved?: () => void): void;
}

interface Card {
  key: string;
  open(): void;
}

/**
 * 화면에 보이는 레포 카드를 자동으로 연다.
 * 레포(`cacheKey`)마다 한 번만 연다: 사용자가 접은 박스, 같은 레포의 다른 카드, 뒤로 가기로 다시 만든 카드는 다시 열지 않는다.
 * 이 기억은 탭(content script)이 살아 있는 동안만 간다.
 */
export function createAutoSummary(o: {
  watcher: VisibilityWatcher;
  isEnabled(): boolean;
  setTimeout(fn: () => void, ms: number): unknown;
}): {
  /** onRemoved: 카드가 사라졌다. 끝나지 않은 자동 요청을 끊었으면 true(돌아오면 다시 연다). */
  register(key: string, el: Element, open: () => void, onRemoved?: () => boolean): void;
  paused(key: string, retryAfterSec?: number): void;
  rateLimited(retryAfterSec: number): void;
  invalidKey(): void;
  markOpened(key: string): void;
  enabledChanged(): void;
} {
  /** 자동으로 연(또는 진행 중인) 레포 */
  const opened = new Set<string>();
  /** 지금 보이는 카드. 안 보이게 되면 빼므로 사라진 카드를 붙잡고 있지 않는다. */
  const visible = new Set<Card>();
  /** 한도로 멈춰 재개를 기다리는 중. 그동안 새로 보인 카드는 열지 않고, 시각이 되면 한꺼번에 연다. */
  let retryScheduled = false;
  /** 키가 없거나 잘못돼 멈췄다. 설정이 바뀌거나(enabledChanged) 페이지를 새로 열 때까지 열지 않는다. */
  let stopped = false;

  function tryOpen(card: Card) {
    if (!o.isEnabled() || stopped || retryScheduled || opened.has(card.key)) return;
    opened.add(card.key);
    card.open();
  }

  function openVisible() {
    for (const card of visible) tryOpen(card);
  }

  /** 한도가 풀릴 시각에 보이는 미처리 카드를 다시 연다. 이미 예약돼 있으면 그대로 둔다. */
  function scheduleResume(retryAfterSec: number) {
    if (retryScheduled) return;
    retryScheduled = true;
    o.setTimeout(() => {
      retryScheduled = false;
      openVisible();
    }, retryAfterSec * 1000);
  }

  return {
    register(key, el, open, onRemoved) {
      const card: Card = { key, open };
      o.watcher.watch(
        el,
        (isVisible) => {
          if (!isVisible) {
            visible.delete(card);
            return;
          }
          visible.add(card);
          tryOpen(card);
        },
        () => {
          visible.delete(card);
          if (onRemoved?.()) opened.delete(key);
        },
      );
    },

    paused(key, retryAfterSec) {
      // 열지 못했으니 기억에서 뺀다. 재시도 시각이 없으면(키 없음) 설정이 바뀔 때까지 멈춘다.
      opened.delete(key);
      if (retryAfterSec === undefined) stopped = true;
      else scheduleResume(retryAfterSec);
    },

    rateLimited(retryAfterSec) {
      // 그 카드는 오류를 펼쳐 보여 주고 있으니(사용자가 직접 다시 시도) 기억에 남겨 두고, 재개만 예약한다.
      scheduleResume(retryAfterSec);
    },

    invalidKey() {
      // 그 카드는 오류를 펼쳐 보여 주고 있으니 기억에 남겨 두고, 키 없음처럼 설정이 바뀔 때까지 멈춘다.
      stopped = true;
    },

    /** 사용자가 직접 연 레포. 접어도 자동으로 다시 열지 않는다. */
    markOpened(key) {
      opened.add(key);
    },

    enabledChanged() {
      // 설정을 다시 저장하면 키 없음·잘못된 키 멈춤도 풀린다(키 자체는 읽지 않는다).
      stopped = false;
      if (o.isEnabled()) openVisible();
    },
  };
}

export type AutoSummary = ReturnType<typeof createAutoSummary>;
