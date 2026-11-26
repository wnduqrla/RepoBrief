import '@/components/styles.css';
import { isSupportedPage } from '@/lib/github-dom';
import { mountOne, settingsReady } from './mount';
import { mountAll } from './mount-all';

export default defineContentScript({
  matches: ['https://github.com/*'],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',

  async main(ctx) {
    await settingsReady;
    const scan = () => {
      if (!isSupportedPage(location.pathname)) return;
      mountAll(document, location.pathname, (target) => {
        mountOne(ctx, target).catch(() => {});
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
