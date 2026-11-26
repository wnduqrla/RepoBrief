import { MODELS } from '@/lib/models';
import type { ErrorKind, ModelId, Summary } from '@/lib/types';
import { icon } from './icons';

export type PanelState =
  | { status: 'loading'; model: ModelId }
  | { status: 'streaming'; model: ModelId; partial: Partial<Summary> }
  | { status: 'done'; model: ModelId; summary: Summary; lowInfo: boolean }
  | { status: 'error'; kind: ErrorKind; retryAfterSec?: number; onRetry(): void; onOpenOptions(): void };

const ROWS: { key: keyof Summary; label: string; skeleton: string }[] = [
  { key: 'problem', label: '문제', skeleton: '88%' },
  { key: 'solution', label: '해결', skeleton: '72%' },
  { key: 'audience', label: '대상', skeleton: '60%' },
];

export function errorMessage(kind: ErrorKind, retryAfterSec?: number): string {
  const retry = retryAfterSec !== undefined ? ` ${retryAfterSec}초 뒤에 다시 시도해 주세요.` : '';
  switch (kind) {
    case 'no-key':
      return 'Gemini API 키를 먼저 설정해 주세요.';
    case 'invalid-key':
      return 'API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.';
    case 'rate-limited':
      return `오늘 무료 한도를 다 썼거나 잠시 너무 많이 요청했어요.${retry}`;
    case 'github-rate-limited':
      return `GitHub 요청 한도에 걸렸어요.${retry || ' 잠시 후 다시 시도해 주세요.'}`;
    case 'private':
      return '비공개 레포는 지원하지 않아요.';
    case 'network':
      return '네트워크 오류가 발생했어요.';
    case 'unknown':
      return '요약 중 문제가 생겼어요.';
  }
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, part?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = cls;
  if (part) el.dataset.part = part;
  return el;
}

function link(text: string, action: string, onClick: () => void): HTMLButtonElement {
  const a = h('button', 'grs-link');
  a.type = 'button';
  a.dataset.action = action;
  a.textContent = text;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return a;
}

export function createSummaryPanel(kind: 'trending' | 'feed' = 'feed'): {
  el: HTMLElement;
  render(state: PanelState): void;
  setVisible(visible: boolean): void;
} {
  // 표시·폭은 Shadow 안에서 처리한다. WXT가 호스트에 `all: initial !important`를 걸어 호스트 인라인 스타일은 먹지 않는다.
  const el = h('section', kind === 'trending' ? 'grs-panel grs-panel--trending' : 'grs-panel');
  el.setAttribute('aria-live', 'polite');
  el.hidden = true;

  function render(state: PanelState) {
    if (state.status === 'error') {
      const row = h('div', 'grs-err');
      const msg = h('span', '');
      msg.textContent = errorMessage(state.kind, state.retryAfterSec);
      row.append(msg);
      if (state.kind === 'no-key' || state.kind === 'invalid-key') {
        row.append(link('설정 열기', 'options', state.onOpenOptions));
      } else if (state.kind !== 'private') {
        row.append(link('다시 시도', 'retry', state.onRetry));
      }
      el.replaceChildren(row);
      return;
    }

    const head = h('div', 'grs-head', 'header');
    const title = h('span', '');
    title.textContent = MODELS[state.model].label + (state.status === 'done' && state.lowInfo ? ' · 정보 부족' : '');
    head.append(icon('spark'), title);

    const values: Partial<Summary> =
      state.status === 'done' ? state.summary : state.status === 'streaming' ? state.partial : {};

    const rows = ROWS.map(({ key, label, skeleton }) => {
      const item = h('div', 'grs-item');
      const lab = h('span', 'grs-lab', 'label');
      lab.textContent = label;
      const text = values[key];
      let val: HTMLElement;
      if (text) {
        val = h('span', 'grs-val', 'value');
        val.textContent = text;
      } else {
        val = h('span', 'grs-skel', 'skeleton');
        val.style.width = skeleton;
      }
      item.append(lab, val);
      return item;
    });

    el.replaceChildren(head, ...rows);
  }

  return {
    el,
    render,
    setVisible(visible) {
      el.hidden = !visible;
    },
  };
}
