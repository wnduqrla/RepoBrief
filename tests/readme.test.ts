import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { cleanReadme, createRepoContextLoader, fetchRepoContext } from '@/lib/readme';

const ref = { owner: 'o', name: 'r' };
const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

/** 레포 요청과 README 요청에 각각 다른 응답을 주는 가짜 fetch */
function fakeFetch(repo: () => Response, readme: () => Response) {
  return vi.fn(async (url: string) => (url.startsWith('https://raw.githubusercontent.com/') ? readme() : repo()));
}

describe('cleanReadme', () => {
  it('배지·이미지·HTML·긴 코드·목차를 지운다', () => {
    const md =
      '[![ci](b.svg)](x)\n![logo](l.png)\n<p align="center">Hello</p>\n## Table of Contents\n- a\n## Intro\nreal\n```\n' +
      'x\n'.repeat(11) +
      '```\n```sh\nnpm i x\n```';
    const out = cleanReadme(md);
    expect(out).not.toMatch(/svg|png|<p|Table of Contents|x\nx\nx/);
    expect(out).toContain('Hello');
    expect(out).toContain('real');
    expect(out).toContain('npm i x');
  });

  it('HTML 주석을 지운다', () => {
    expect(cleanReadme('a<!-- hidden -->b')).toBe('ab');
  });

  it('한국어 목차 섹션도 지운다', () => {
    expect(cleanReadme('# 제목\n## 목차\n- 1\n- 2\n## 소개\n본문')).toBe('# 제목\n## 소개\n본문');
  });

  it('빈 줄 3개 이상은 2개로', () => {
    expect(cleanReadme('a\n\n\n\nb')).toBe('a\n\nb');
  });

  it('최대 길이에서 자른다', () => {
    expect(cleanReadme('a'.repeat(9000)).length).toBe(8000);
  });

  it('이미지뿐인 README는 빈 문자열', () => {
    expect(cleanReadme('![a](b.png)\n[![c](d)](e)')).toBe('');
  });
});

describe('fetchRepoContext', () => {
  it('레포 404면 private 오류', async () => {
    const f = fakeFetch(() => new Response('', { status: 404 }), () => new Response('# hi'));
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'private' });
  });

  it('rate limit이면 github-rate-limited와 남은 초', async () => {
    const reset = Math.floor(Date.now() / 1000) + 30;
    const limited = () =>
      new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } });
    const f = fakeFetch(limited, limited);
    const err = await fetchRepoContext(ref, f as unknown as typeof fetch).catch((e) => e);
    expect(err.kind).toBe('github-rate-limited');
    expect(err.retryAfterSec).toBeGreaterThanOrEqual(29);
    expect(err.retryAfterSec).toBeLessThanOrEqual(30);
  });

  it('네트워크 오류면 network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'network' });
  });

  it('README 404면 빈 readme와 lowInfo', async () => {
    const f = fakeFetch(
      () => json({ description: 'd', topics: ['t'], language: 'Go', default_branch: 'main' }),
      () => new Response('', { status: 404 }),
    );
    expect(await fetchRepoContext(ref, f as unknown as typeof fetch)).toEqual({
      ref,
      description: 'd',
      topics: ['t'],
      language: 'Go',
      readme: '',
      lowInfo: true,
    });
  });

  it('정상 README는 정리해서 넣고, 헤더를 보낸다', async () => {
    const body = 'This project does something useful. '.repeat(10);
    const f = fakeFetch(
      () => json({ description: null, language: null, default_branch: 'main' }),
      () => new Response(`![x](y.png)\n${body}`),
    );
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch);
    expect(ctx.readme).toBe(body.trim());
    expect(ctx.lowInfo).toBe(false);
    expect(ctx.description).toBe('');
    expect(ctx.topics).toEqual([]);
    const calls = f.mock.calls as unknown as [string, RequestInit][];
    const repoCall = calls.find(([u]) => u === 'https://api.github.com/repos/o/r')!;
    const readmeCall = calls.find(([u]) => u === 'https://raw.githubusercontent.com/o/r/main/README.md')!;
    expect(repoCall[1].headers).toMatchObject({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
    expect(readmeCall).toBeDefined();
    expect(calls.filter(([u]) => u.startsWith('https://api.github.com/'))).toHaveLength(1);
  });

  it('레포 API 응답의 기본 브랜치와 URL 인코딩된 경로를 README 요청에 쓴다', async () => {
    const f = fakeFetch(
      () => json({ default_branch: 'feature/readme' }),
      () => new Response('README contents'),
    );
    await fetchRepoContext({ owner: 'my org', name: 'repo name' }, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/my%20org/repo%20name/feature/readme/README.md',
    );
  });

  it('일반적이지 않은 README 파일 이름도 찾는다', async () => {
    const f = vi.fn(async (url: string) => {
      if (url.startsWith('https://raw.githubusercontent.com/') && url.endsWith('/README.rst')) {
        return new Response('Project documentation');
      }
      if (url.startsWith('https://raw.githubusercontent.com/')) return new Response('', { status: 404 });
      return json({ default_branch: 'main' });
    });
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch);
    expect(ctx.readme).toBe('Project documentation');
    expect(f).toHaveBeenCalledTimes(5);
  });
});

describe('createRepoContextLoader', () => {
  beforeEach(() => fakeBrowser.reset());

  it('같은 레포를 한 번만 가져온다(대소문자 무시)', async () => {
    const f = fakeFetch(() => json({ description: 'd', default_branch: 'main' }), () => new Response('readme'));
    const loader = createRepoContextLoader(f as unknown as typeof fetch);
    loader.prefetch(ref);
    await loader.load({ owner: 'O', name: 'R' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('다른 loader에서도 성공한 컨텍스트를 재사용한다', async () => {
    const f = fakeFetch(() => json({ description: 'd', default_branch: 'main' }), () => new Response('readme'));
    const firstLoader = createRepoContextLoader(f as unknown as typeof fetch);
    await firstLoader.load(ref);
    const secondLoader = createRepoContextLoader(f as unknown as typeof fetch);
    await secondLoader.load(ref);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('실패한 결과를 기억하지 않는다', async () => {
    let fail = true;
    const f = vi.fn(async (url: string) => {
      if (fail) throw new TypeError('Failed to fetch');
      return url.startsWith('https://raw.githubusercontent.com/')
        ? new Response('readme')
        : json({ description: 'd', default_branch: 'main' });
    });
    const loader = createRepoContextLoader(f as unknown as typeof fetch);
    await expect(loader.load(ref)).rejects.toMatchObject({ kind: 'network' });
    fail = false;
    await expect(loader.load(ref)).resolves.toMatchObject({ description: 'd' });
  });

  it('prefetch 실패는 밖으로 새지 않는다', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('x');
    });
    const loader = createRepoContextLoader(f as unknown as typeof fetch);
    expect(() => loader.prefetch(ref)).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });
});
