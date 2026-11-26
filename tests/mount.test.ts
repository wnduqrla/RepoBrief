import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { mountAll } from '@/entrypoints/content/mount-all';

const load = (f: string) => {
  document.body.innerHTML = readFileSync(`tests/fixtures/${f}`, 'utf8');
  return document.body;
};

describe('mountAll', () => {
  it('두 번 불러도 같은 항목에 한 번만', () => {
    const root = load('trending.html');
    const m = vi.fn();
    expect(mountAll(root, '/trending', m)).toBe(3);
    expect(mountAll(root, '/trending', m)).toBe(0);
    expect(m).toHaveBeenCalledTimes(3);
  });

  it('새 항목이 추가되면 그것만 마운트', () => {
    const root = load('feed.html');
    const m = vi.fn();
    expect(mountAll(root, '/feed', m)).toBe(4);
    const article = root.querySelector('article')!;
    const clone = article.cloneNode(true) as HTMLElement;
    article.parentElement!.append(clone);
    expect(mountAll(root, '/feed', m)).toBe(1);
  });
});

describe('mountAll: Turbo 스냅샷 복원', () => {
  it('복제된 항목(뒤로 가기 캐시)은 다시 마운트하고, 그림자 없는 옛 호스트는 지운다', () => {
    const root = load('trending.html');
    const m = vi.fn();
    expect(mountAll(root, '/trending', m)).toBe(3);
    // 우리가 붙인 호스트처럼 생긴 요소를 넣고, 페이지 전체를 cloneNode로 바꿔치기(Turbo 캐시 복원과 같음)
    root.querySelectorAll('article.Box-row').forEach((row) => {
      row.querySelector('.starring-container')!.before(document.createElement('grs-button'));
      row.append(document.createElement('grs-panel'));
    });
    const snapshot = root.firstElementChild!.cloneNode(true);
    root.replaceChildren(snapshot);
    expect(mountAll(root, '/trending', m)).toBe(3);
    expect(root.querySelectorAll('grs-button, grs-panel')).toHaveLength(0);
  });
});
