import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { createSummaryButton } from '@/components/summary-button';
import { createSummaryPanel, type PanelState } from '@/components/summary-panel';
import type { RepoTarget } from '@/lib/github-dom';
import { parseSections } from '@/lib/sections';
import { SUMMARIZE_PORT, type BgMessage, type ModelId, type SummarizeEvent, type SummarizeRequest } from '@/lib/types';

function send(msg: BgMessage) {
  browser.runtime.sendMessage(msg).catch(() => {});
}

/** 레포 항목 하나에 요약 버튼(Star 왼쪽)과 요약 박스(항목 맨 아래)를 붙인다. */
export async function mountOne(ctx: ContentScriptContext, target: RepoTarget): Promise<void> {
  const { ref } = target;
  const panel = createSummaryPanel();
  let port: Browser.runtime.Port | null = null;
  let open = false;
  let model: ModelId | null = null;

  const panelUi = await createShadowRootUi(ctx, {
    name: 'grs-panel',
    position: 'inline',
    anchor: target.panelHost,
    append: 'last',
    onMount(container, _shadow, host) {
      host.style.display = 'none';
      host.style.maxWidth = target.kind === 'trending' ? '75%' : '100%';
      container.append(panel.el);
    },
  });
  panelUi.mount();
  const panelHost = panelUi.shadowHost;

  const button = createSummaryButton(() => (open ? close() : start()));

  const buttonUi = await createShadowRootUi(ctx, {
    name: 'grs-button',
    position: 'inline',
    anchor: target.starControl,
    append: 'before',
    onMount(container, _shadow, host) {
      host.style.display = 'inline-flex';
      host.style.marginRight = '8px';
      host.style.verticalAlign = 'top';
      const parent = target.starControl.parentElement;
      if (parent && getComputedStyle(parent).display !== 'flex') {
        parent.style.display = 'flex';
        parent.style.alignItems = 'flex-start';
      }
      container.append(button.el);
      button.el.addEventListener('pointerenter', () => send({ type: 'prefetch', ref }), { once: true });
    },
  });
  buttonUi.mount();

  function render(state: PanelState) {
    panel.render(state);
  }

  function onEvent(e: SummarizeEvent) {
    switch (e.type) {
      case 'start':
        model = e.model;
        render({ status: 'loading', model: e.model });
        break;
      case 'delta':
        if (model) render({ status: 'streaming', model, partial: parseSections(e.text) });
        break;
      case 'done':
        render({ status: 'done', model: e.model, summary: e.summary, lowInfo: e.lowInfo });
        port?.disconnect();
        port = null;
        break;
      case 'error':
        render({
          status: 'error',
          kind: e.kind,
          retryAfterSec: e.retryAfterSec,
          onRetry: () => {
            close();
            start();
          },
          onOpenOptions: () => send({ type: 'open-options' }),
        });
        port?.disconnect();
        port = null;
        break;
    }
  }

  function start() {
    open = true;
    model = null;
    button.setExpanded(true);
    panel.el.replaceChildren();
    panelHost.style.display = 'block';
    try {
      port = browser.runtime.connect({ name: SUMMARIZE_PORT });
      port.onMessage.addListener(onEvent);
      port.postMessage({ type: 'summarize', ref } satisfies SummarizeRequest);
    } catch {
      onEvent({ type: 'error', kind: 'unknown' });
    }
  }

  function close() {
    open = false;
    port?.disconnect();
    port = null;
    button.setExpanded(false);
    panelHost.style.display = 'none';
  }
}
