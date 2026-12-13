import '@/components/styles.css';
import { isSupportedPage } from '@/lib/github-dom';
import { autoSummaryItem } from '@/lib/settings';
import { createAutoSummary, type VisibilityWatcher } from './auto-summary';
import { mountOne, settingsReady } from './mount';
import { mountAll } from './mount-all';

/** 카드가 이만큼 보이면 "보인다"로 친다. */
const VISIBLE_RATIO = 0.1;

/**
 * 모든 카드가 함께 쓰는 IntersectionObserver 하나.
 * GitHub의 SPA 이동·Turbo 복원으로 문서에서 빠진 카드는 `prune`에서 관찰을 끝내 콜백을 붙잡지 않는다.
 */
function createVisibilityWatcher(): VisibilityWatcher & { prune(): void; disconnect(): void } {
  const callbacks = new Map<Element, { cb: (visible: boolean) => void; onRemoved?: () => void }>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) callbacks.get(e.target)?.cb(e.isIntersecting && e.intersectionRatio >= VISIBLE_RATIO);
    },
    { threshold: VISIBLE_RATIO },
  );
  return {
    watch(el, cb, onRemoved) {
      callbacks.set(el, { cb, onRemoved });
      observer.observe(el);
    },
    prune() {
      for (const [el, { onRemoved }] of callbacks) {
        if (el.isConnected) continue;
        observer.unobserve(el);
        callbacks.delete(el);
        onRemoved?.();
      }
    },
    disconnect() {
      observer.disconnect();
      callbacks.clear();
    },
  };
}

export default defineContentScript({
  matches: ['https://github.com/*'],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',

  async main(ctx) {
    // 자동 요약 켬/끔만 읽는다(키는 content script에서 읽지 않는다).
    let [autoEnabled] = await Promise.all([autoSummaryItem.getValue(), settingsReady]);
    const watcher = createVisibilityWatcher();
    const auto = createAutoSummary({
      watcher,
      isEnabled: () => autoEnabled,
      setTimeout: (fn, ms) => ctx.setTimeout(fn, ms),
    });
    // 꺼도 이미 열린 박스는 그대로 두고, 새로 자동으로 여는 것만 멈춘다.
    const unwatchAuto = autoSummaryItem.watch((v) => {
      autoEnabled = v;
      auto.enabledChanged();
    });
    ctx.onInvalidated(() => {
      unwatchAuto();
      watcher.disconnect();
    });

    const scan = () => {
      watcher.prune();
      if (!isSupportedPage(location.pathname)) return;
      mountAll(document, location.pathname, (target) => {
        mountOne(ctx, target, auto).catch(() => {});
      });
    };

    let timer: number | undefined;
    const scheduleScan = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = ctx.setTimeout(scan, 200);
    };

    scan();
    ctx.addEventListener(window, 'wxt:locationchange', scheduleScan);
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
    ctx.onInvalidated(() => observer.disconnect());
  },
});
