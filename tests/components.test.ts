import { describe, expect, it, vi } from 'vitest';
import { createSummaryButton } from '@/components/summary-button';
import { createSummaryPanel, errorMessage } from '@/components/summary-panel';

describe('createSummaryButton', () => {
  it('라벨·aria·캐럿 토글', () => {
    const onToggle = vi.fn();
    const b = createSummaryButton(onToggle);
    expect(b.el.textContent).toContain('요약');
    expect(b.el.getAttribute('aria-expanded')).toBe('false');
    expect(b.el.querySelector('[data-part="caret"]')!.getAttribute('data-dir')).toBe('down');
    b.setExpanded(true);
    expect(b.el.getAttribute('aria-expanded')).toBe('true');
    expect(b.el.querySelector('[data-part="caret"]')!.getAttribute('data-dir')).toBe('up');
    b.el.click();
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('폼 제출 버튼이 아니다', () => {
    expect(createSummaryButton(() => {}).el.type).toBe('button');
  });
});

describe('createSummaryPanel', () => {
  const header = (el: HTMLElement) => el.querySelector('[data-part="header"]')?.textContent?.trim();
  const labels = (el: HTMLElement) => [...el.querySelectorAll('[data-part="label"]')].map((n) => n.textContent);
  const skeletons = (el: HTMLElement) => el.querySelectorAll('[data-part="skeleton"]').length;

  it('done: 머리줄은 모델명만, 세 항목', () => {
    const p = createSummaryPanel();
    p.render({ status: 'done', model: 'gemini-3.1-flash-lite', summary: { problem: 'P', solution: 'S', audience: 'A' }, lowInfo: false });
    expect(header(p.el)).toBe('Gemini 3.1 Flash-Lite');
    expect(labels(p.el)).toEqual(['문제', '해결', '대상']);
    expect([...p.el.querySelectorAll('[data-part="value"]')].map((n) => n.textContent)).toEqual(['P', 'S', 'A']);
    expect(p.el.textContent).not.toMatch(/다시 요약|요약됨/);
    expect(skeletons(p.el)).toBe(0);
  });

  it('lowInfo면 머리줄에 정보 부족', () => {
    const p = createSummaryPanel();
    p.render({ status: 'done', model: 'gemini-3.8-flash', summary: { problem: 'P', solution: 'S', audience: 'A' }, lowInfo: true });
    expect(header(p.el)).toBe('Gemini 3.8 Flash · 정보 부족');
  });

  it('loading: 세 줄 모두 스켈레톤', () => {
    const p = createSummaryPanel();
    p.render({ status: 'loading', model: 'gemini-3.1-flash-lite' });
    expect(header(p.el)).toBe('Gemini 3.1 Flash-Lite');
    expect(skeletons(p.el)).toBe(3);
  });

  it('streaming: 채워진 항목은 텍스트, 나머지는 스켈레톤', () => {
    const p = createSummaryPanel();
    p.render({ status: 'streaming', model: 'gemini-3.1-flash-lite', partial: { problem: 'P' } });
    expect(p.el.querySelector('[data-part="value"]')!.textContent).toBe('P');
    expect(skeletons(p.el)).toBe(2);
  });

  it('요약 텍스트는 HTML로 해석하지 않는다', () => {
    const p = createSummaryPanel();
    p.render({ status: 'done', model: 'gemini-3.1-flash-lite', summary: { problem: '<img src=x onerror=alert(1)>', solution: 'S', audience: 'A' }, lowInfo: false });
    expect(p.el.querySelector('img')).toBeNull();
  });

  it('no-key 오류는 설정 열기 링크를 부른다', () => {
    const p = createSummaryPanel();
    const onOpenOptions = vi.fn();
    const onRetry = vi.fn();
    p.render({ status: 'error', kind: 'no-key', onRetry, onOpenOptions });
    expect(p.el.textContent).toContain('Gemini API 키를 먼저 설정해 주세요.');
    expect(header(p.el)).toBeUndefined();
    (p.el.querySelector('[data-action="options"]') as HTMLElement).click();
    expect(onOpenOptions).toHaveBeenCalledOnce();
    expect(p.el.querySelector('[data-action="retry"]')).toBeNull();
  });

  it('network 오류는 다시 시도 링크', () => {
    const p = createSummaryPanel();
    const onRetry = vi.fn();
    p.render({ status: 'error', kind: 'network', onRetry, onOpenOptions: vi.fn() });
    (p.el.querySelector('[data-action="retry"]') as HTMLElement).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('private 오류는 링크 없음', () => {
    const p = createSummaryPanel();
    p.render({ status: 'error', kind: 'private', onRetry: vi.fn(), onOpenOptions: vi.fn() });
    expect(p.el.querySelector('[data-action]')).toBeNull();
  });
});

describe('errorMessage', () => {
  it('문구', () => {
    expect(errorMessage('no-key')).toBe('Gemini API 키를 먼저 설정해 주세요.');
    expect(errorMessage('invalid-key')).toBe('API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.');
    expect(errorMessage('rate-limited', 37)).toBe('오늘 무료 한도를 다 썼거나 잠시 너무 많이 요청했어요. 37초 뒤에 다시 시도해 주세요.');
    expect(errorMessage('rate-limited')).toBe('오늘 무료 한도를 다 썼거나 잠시 너무 많이 요청했어요.');
    expect(errorMessage('github-rate-limited', 5)).toBe('GitHub 요청 한도에 걸렸어요. 5초 뒤에 다시 시도해 주세요.');
    expect(errorMessage('github-rate-limited')).toBe('GitHub 요청 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.');
    expect(errorMessage('private')).toBe('비공개 레포는 지원하지 않아요.');
    expect(errorMessage('network')).toBe('네트워크 오류가 발생했어요.');
    expect(errorMessage('unknown')).toBe('요약 중 문제가 생겼어요.');
  });
});

describe('패널 표시와 폭', () => {
  it('처음엔 숨겨져 있고 setVisible로 바뀐다(Shadow 안에서 처리)', () => {
    const p = createSummaryPanel('feed');
    expect(p.el.hidden).toBe(true);
    p.setVisible(true);
    expect(p.el.hidden).toBe(false);
    p.setVisible(false);
    expect(p.el.hidden).toBe(true);
  });

  it('트렌딩은 설명 폭(75%) 클래스를 단다', () => {
    expect(createSummaryPanel('trending').el.classList.contains('grs-panel--trending')).toBe(true);
    expect(createSummaryPanel('feed').el.classList.contains('grs-panel--trending')).toBe(false);
  });
});

describe('onHoverIntent', () => {
  it('200ms 머물면 한 번만 부르고, 그 전에 떠나면 부르지 않는다', async () => {
    vi.useFakeTimers();
    const { onHoverIntent } = await import('@/components/hover-intent');
    const el = document.createElement('button');
    const cb = vi.fn();
    onHoverIntent(el, 200, cb);
    el.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(150);
    el.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(500);
    expect(cb).not.toHaveBeenCalled();
    el.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(200);
    el.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(200);
    expect(cb).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

describe('영어 표시', () => {
  it('버튼은 Summarize', () => {
    expect(createSummaryButton(() => {}, 'en').el.textContent).toContain('Summarize');
  });

  it('박스 라벨·정보 부족·오류가 영어', () => {
    const p = createSummaryPanel('feed', () => 'en');
    p.render({ status: 'done', model: 'gemini-3.1-flash-lite', summary: { problem: 'P', solution: 'S', audience: 'A' }, lowInfo: true });
    expect([...p.el.querySelectorAll('[data-part="label"]')].map((n) => n.textContent)).toEqual(['Problem', 'Solution', 'Audience']);
    expect(p.el.querySelector('[data-part="header"]')!.textContent!.trim()).toBe('Gemini 3.1 Flash-Lite · Limited info');
    p.render({ status: 'error', kind: 'no-key', onRetry: () => {}, onOpenOptions: () => {} });
    expect(p.el.textContent).toContain('Set your Gemini API key first.');
    expect(p.el.textContent).toContain('Open settings');
  });
});

describe('라벨 열 정렬', () => {
  it('패널에 언어를 표시해 라벨 열 폭을 언어별로 고정한다', () => {
    let locale: 'ko' | 'en' = 'en';
    const p = createSummaryPanel('feed', () => locale);
    p.render({ status: 'loading', model: 'gemini-3.1-flash-lite' });
    expect(p.el.dataset.locale).toBe('en');
    locale = 'ko';
    p.render({ status: 'loading', model: 'gemini-3.1-flash-lite' });
    expect(p.el.dataset.locale).toBe('ko');
  });
});
