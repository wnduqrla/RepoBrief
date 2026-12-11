import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { onHoverIntent } from '@/components/hover-intent';
import { createSummaryButton } from '@/components/summary-button';
import { createSummaryPanel } from '@/components/summary-panel';
import type { RepoTarget } from '@/lib/github-dom';
import { DEFAULT_MODEL } from '@/lib/models';
import { UI_TAGS } from '@/lib/selectors';
import type { Locale } from '@/lib/i18n';
import { apiKeyItem, getLocale, languageItem, modelItem } from '@/lib/settings';
import { SUMMARIZE_PORT, type BgMessage, type ModelId } from '@/lib/types';
import { createSummaryController, type PortLike } from './controller';
import { autoSummarizeWhenVisible } from './auto-summarize';

const HOVER_INTENT_MS = 200;

function send(msg: BgMessage) {
  browser.runtime.sendMessage(msg).catch(() => {});
}

// 스켈레톤 머리줄에 쓸 현재 모델. 설정이 바뀌면 따라간다(키는 읽지 않는다).
let currentModel: ModelId = DEFAULT_MODEL;
modelItem.watch((m) => (currentModel = m));

// 버튼·박스 문구 언어. 설정에서 바꾸면 이후 렌더부터 따라간다(버튼 라벨은 새로고침 후 반영).
let currentLocale: Locale = 'en';
languageItem.watch(() => void getLocale().then((l) => (currentLocale = l)));

/** 첫 스캔 전에 모델·언어를 읽어 둔다. 그래야 처음 붙는 버튼부터 올바른 언어로 나온다. */
export const settingsReady: Promise<void> = Promise.all([modelItem.getValue(), getLocale()]).then(([m, l]) => {
  currentModel = m;
  currentLocale = l;
});

/**
 * 레포 항목 하나에 요약 버튼(Star 왼쪽)과 요약 박스(항목 맨 아래)를 붙인다.
 * WXT가 Shadow 호스트에 `all: initial !important`를 걸기 때문에, 표시·간격·폭은 모두 Shadow 안의 CSS로 처리한다.
 */
export async function mountOne(ctx: ContentScriptContext, target: RepoTarget): Promise<void> {
  const panel = createSummaryPanel(target.kind, () => currentLocale);
  let toggle = () => {};
  const button = createSummaryButton(() => toggle(), currentLocale);

  const controller = createSummaryController({
    ref: target.ref,
    connect: () => browser.runtime.connect({ name: SUMMARIZE_PORT }) as unknown as PortLike,
    panel,
    button,
    openOptions: () => send({ type: 'open-options' }),
    getModel: () => currentModel,
  });
  toggle = controller.toggle;

  const panelUi = await createShadowRootUi(ctx, {
    name: UI_TAGS[1],
    position: 'inline',
    anchor: target.panelHost,
    append: 'last',
    onMount(container) {
      container.append(panel.el);
    },
  });
  panelUi.mount();

  const buttonUi = await createShadowRootUi(ctx, {
    name: UI_TAGS[0],
    position: 'inline',
    anchor: target.starControl,
    append: 'before',
    onMount(container) {
      // 피드 카드에서는 Star 묶음의 부모가 block이라 버튼이 위로 쌓인다. 가로로 나란히 두기 위해 flex로 바꾼다.
      const parent = target.starControl.parentElement;
      if (parent && getComputedStyle(parent).display === 'block') {
        parent.style.display = 'flex';
        parent.style.alignItems = 'flex-start';
      }
      container.append(button.el);
      onHoverIntent(button.el, HOVER_INTENT_MS, () => send({ type: 'prefetch', ref: target.ref }));
    },
  });
  buttonUi.mount();

  if (target.kind === 'feed') {
    ctx.onInvalidated(
      autoSummarizeWhenVisible(
        target.panelHost,
        async () => Boolean(await apiKeyItem.getValue()),
        controller.toggle,
      ),
    );
  }
}
