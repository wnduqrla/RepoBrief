/** 요소가 화면에 보이는지 알려 준다. 실제 구현은 index.ts의 IntersectionObserver. */
export interface VisibilityWatcher {
  /** onRemoved: 요소가 문서에서 빠져(SPA 이동 등) 관찰을 끝냈다. */
  watch(el: Element, cb: (visible: boolean) => void, onRemoved?: () => void): void;
}

interface Card {
  key: string;
  open(): void;
  /** 이 카드를 자동으로 열었다(또는 진행 중이다) */
  opened: boolean;
}

/**
 * 화면에 보이는 레포 카드를 자동으로 연다.
 * 카드마다 한 번만 연다. 피드에 같은 레포 카드가 여러 개면 모두 연다(같은 레포 요청은 백그라운드가 하나로 합치고, 끝난 요약은 캐시에서 온다).
 * 사용자가 버튼을 눌러 열거나 접은 레포는 그 레포의 어느 카드도(뒤로 가기로 다시 만든 카드 포함) 자동으로 열지 않는다.
 * 이 기억은 탭(content script)이 살아 있는 동안만 간다.
 */
export function createAutoSummary(o: {
  watcher: VisibilityWatcher;
  isEnabled(): boolean;
  setTimeout(fn: () => void, ms: number): unknown;
}): {
  /** onRemoved: 카드가 사라졌다(진행 중인 요청을 끊는 데 쓴다). */
  register(key: string, el: Element, open: () => void, onRemoved?: () => void): void;
  paused(key: string, retryAfterSec?: number): void;
  rateLimited(retryAfterSec: number): void;
  invalidKey(): void;
  userToggled(key: string): void;
  enabledChanged(): void;
} {
  /** 사용자가 직접 열거나 접은 레포 */
  const userChosen = new Set<string>();
  /** 문서에 붙어 있는 카드(레포 → 카드). paused를 받은 레포의 카드를 다시 열 수 있게 하는 데 쓴다. */
  const cards = new Map<string, Set<Card>>();
  /** 지금 보이는 카드. 안 보이게 되면 빼므로 사라진 카드를 붙잡고 있지 않는다. */
  const visible = new Set<Card>();
  /** 한도로 멈춰 재개를 기다리는 중. 그동안 새로 보인 카드는 열지 않고, 시각이 되면 한꺼번에 연다. */
  let retryScheduled = false;
  /** 키가 없거나 잘못돼 멈췄다. 설정이 바뀌거나(enabledChanged) 페이지를 새로 열 때까지 열지 않는다. */
  let stopped = false;

  function tryOpen(card: Card) {
    if (!o.isEnabled() || stopped || retryScheduled || card.opened || userChosen.has(card.key)) return;
    card.opened = true;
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
      const card: Card = { key, open, opened: false };
      const same = cards.get(key) ?? new Set<Card>();
      same.add(card);
      cards.set(key, same);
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
          same.delete(card);
          if (!same.size && cards.get(key) === same) cards.delete(key);
          onRemoved?.();
        },
      );
    },

    paused(key, retryAfterSec) {
      // 열지 못했으니 그 레포의 카드를 다시 열 수 있게 한다(이미 박스를 보여 주는 카드는 open()이 아무것도 하지 않는다).
      // 재시도 시각이 없으면(키 없음) 설정이 바뀔 때까지 멈춘다.
      cards.get(key)?.forEach((c) => (c.opened = false));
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

    /** 사용자가 버튼을 눌러 열거나 접은 레포. 그 레포는 더 이상 자동으로 열지 않는다. */
    userToggled(key) {
      userChosen.add(key);
    },

    enabledChanged() {
      // 설정을 다시 저장하면 키 없음·잘못된 키 멈춤도 풀린다(키 자체는 읽지 않는다).
      stopped = false;
      if (o.isEnabled()) openVisible();
    },
  };
}

export type AutoSummary = ReturnType<typeof createAutoSummary>;
