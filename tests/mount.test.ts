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
    clone.querySelector('section')!.removeAttribute('data-grs-mounted');
    article.parentElement!.append(clone);
    expect(mountAll(root, '/feed', m)).toBe(1);
  });
});
