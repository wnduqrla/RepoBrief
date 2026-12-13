import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findRepoTargets, isSupportedPage } from '@/lib/github-dom';

const load = (f: string) => {
  document.body.innerHTML = readFileSync(`tests/fixtures/${f}`, 'utf8');
  return document.body;
};

describe('findRepoTargets', () => {
  it('트렌딩: 항목마다 하나, Star 컨테이너와 레포', () => {
    const t = findRepoTargets(load('trending.html'), '/trending');
    expect(t.map((x) => x.ref)).toEqual([
      { owner: 'acme', name: 'quickdiff' },
      { owner: 'Moonrise-AI', name: 'LocalRAG' },
      { owner: 'pixelfox', name: 'tiny-ui.kit' },
    ]);
    expect(t.every((x) => x.kind === 'trending')).toBe(true);
    expect(t.every((x) => x.starControl.classList.contains('starring-container'))).toBe(true);
    expect(t.every((x) => x.panelHost.matches('article.Box-row'))).toBe(true);
  });

  it('피드: 묶음 카드는 레포마다, 포크 카드는 카드의 레포, 사이드바·스타 없는 항목 제외', () => {
    const t = findRepoTargets(load('feed.html'), '/feed');
    expect(t.map((x) => `${x.ref.owner}/${x.ref.name}`)).toEqual([
      'shellsage/termcast',
      'user3/whiteboard-sync',
      'byteforge/sqlens',
      'opencanvas/canvas-kit',
    ]);
    expect(t.every((x) => x.kind === 'feed')).toBe(true);
    expect(t.map((x) => x.panelHost.getAttribute('aria-label'))).toEqual([
      'repository body 0',
      'repository body 1',
      'repository body 2-0',
      'repository body 2-1',
    ]);
  });

  it('트렌딩 카드에서 설명과 언어를 읽는다', () => {
    const t = findRepoTargets(load('trending.html'), '/trending');
    expect(t[0]!.hint).toEqual({ description: 'Semantic diffs for JSON and YAML.', language: 'Rust' });
  });

  it('언어 요소가 없으면 language는 null', () => {
    const t = findRepoTargets(load('trending.html'), '/trending');
    expect(t[1]!.hint?.language).toBeNull();
  });

  it('피드 포크 카드는 설명이 없다', () => {
    const t = findRepoTargets(load('feed.html'), '/feed');
    const fork = t.find((x) => x.ref.name === 'whiteboard-sync');
    expect(fork!.hint).toBeUndefined();
  });

  it('트렌딩 설명은 Star 메뉴의 빈 p가 있어도 읽는다', () => {
    const t = findRepoTargets(load('trending.html'), '/trending');
    expect(t[1]!.hint?.description).toBe('Private RAG over your docs.');
  });

  it('피드 설명은 class 없는 div에서 읽는다', () => {
    const t = findRepoTargets(load('feed.html'), '/feed');
    expect(t[0]!.hint?.description).toBe('Record terminal sessions as web embeds.');
  });

  it('피드 언어는 Repo Details에서 읽고 없으면 null', () => {
    const t = findRepoTargets(load('feed.html'), '/feed');
    expect(t[3]!.hint?.language).toBe('Go');
    expect(t[0]!.hint?.language).toBeNull();
  });

  it('피드 설명은 자식 요소가 없는 div만 읽는다', () => {
    document.body.innerHTML =
      '<section aria-label="repository body 0"><div><a href="/a/b">a/b</a><div>Only the description.</div></div>' +
      '<div class="starring-container js-social-container"><form action="/a/b/star"></form></div></section>';
    expect(findRepoTargets(document.body, '/feed')[0]!.hint?.description).toBe('Only the description.');
  });

  it('설명도 언어도 못 읽으면 hint는 undefined', () => {
    document.body.innerHTML = '<article class="Box-row"><div class="starring-container js-social-container"><form action="/a/b/star"></form></div></article>';
    expect(findRepoTargets(document.body, '/trending')[0]!.hint).toBeUndefined();
  });

  it('지원하지 않는 페이지면 빈 배열', () => {
    expect(findRepoTargets(load('trending.html'), '/acme/quickdiff')).toEqual([]);
  });
});

describe('isSupportedPage', () => {
  it('트렌딩·홈·피드·대시보드만', () => {
    expect(['/trending', '/trending/rust', '/', '/dashboard', '/feed'].map(isSupportedPage)).toEqual([true, true, true, true, true]);
    expect(['/owner/repo', '/trendingx', '/settings'].map(isSupportedPage)).toEqual([false, false, false]);
  });
});
