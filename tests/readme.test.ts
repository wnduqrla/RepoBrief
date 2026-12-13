import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { README_FILES, cleanReadme, createRepoContextLoader, fetchRepoContext } from '@/lib/readme';

const ref = { owner: 'o', name: 'r' };
const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, ...init });

/** 레포 요청과 README 요청에 각각 다른 응답을 주는 가짜 fetch */
function fakeFetch(repo: () => Response, readme: (url: string) => Response) {
  return vi.fn(async (url: string) => (url.startsWith('https://raw.githubusercontent.com/') ? readme(url) : repo()));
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
  const isRaw = (u: string) => u.startsWith('https://raw.githubusercontent.com/');
  const isApi = (u: string) => u.startsWith('https://api.github.com/');
  const urls = (f: ReturnType<typeof vi.fn>) => (f.mock.calls as unknown as [string][]).map(([u]) => u);
  const notFound = () => new Response('', { status: 404 });
  const body = 'This project does something useful. '.repeat(10);

  it('README와 hint가 있으면 API를 부르지 않는다', async () => {
    const f = fakeFetch(() => json({ description: 'api', language: 'Go' }), () => new Response(body));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, { description: 'hint d', language: 'Rust' });
    expect(ctx).toEqual({
      ref,
      description: 'hint d',
      topics: [],
      language: 'Rust',
      readme: body.trim(),
      lowInfo: false,
    });
    expect(urls(f).filter(isApi)).toHaveLength(0);
  });

  it('hint에 값이 없으면 빈 설명과 null 언어', async () => {
    const f = fakeFetch(() => json({}), () => new Response(body));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, {});
    expect(ctx.description).toBe('');
    expect(ctx.language).toBeNull();
  });

  it('raw 주소는 브랜치 대신 HEAD를 쓴다', async () => {
    const f = fakeFetch(() => json({}), () => new Response(body));
    await fetchRepoContext(ref, f as unknown as typeof fetch, {});
    expect(urls(f)[0]).toBe('https://raw.githubusercontent.com/o/r/HEAD/README.md');
  });

  it('소문자 readme.md도 찾는다', async () => {
    const f = vi.fn(async (url: string) => (url.endsWith('/readme.md') ? new Response(body) : notFound()));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, {});
    expect(ctx.readme).toBe(body.trim());
    expect(urls(f)).toEqual([
      'https://raw.githubusercontent.com/o/r/HEAD/README.md',
      'https://raw.githubusercontent.com/o/r/HEAD/readme.md',
    ]);
  });

  it('owner와 name은 URL 인코딩한다', async () => {
    const f = fakeFetch(() => json({}), () => new Response(body));
    await fetchRepoContext({ owner: 'my org', name: 'repo name' }, f as unknown as typeof fetch, {});
    expect(urls(f)[0]).toBe('https://raw.githubusercontent.com/my%20org/repo%20name/HEAD/README.md');
  });

  it('일반적이지 않은 README 파일 이름도 찾는다', async () => {
    const f = vi.fn(async (url: string) => (url.endsWith('/README.rst') ? new Response('Project documentation') : notFound()));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, {});
    expect(ctx.readme).toBe('Project documentation');
    expect(urls(f)).toHaveLength(README_FILES.indexOf('README.rst') + 1);
  });

  it('README가 하나도 없으면 API로 설명을 보충하고 lowInfo', async () => {
    const f = fakeFetch(() => json({ description: 'api d', topics: ['t'], language: 'Go' }), notFound);
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, { description: 'hint d', language: 'Rust' });
    expect(ctx).toEqual({ ref, description: 'api d', topics: ['t'], language: 'Go', readme: '', lowInfo: true });
    expect(urls(f).filter(isRaw)).toHaveLength(README_FILES.length);
    expect(urls(f).filter(isApi)).toEqual(['https://api.github.com/repos/o/r']);
  });

  it('API에 설명이 없으면 hint 값을 쓴다', async () => {
    const f = fakeFetch(() => json({ description: null, language: null }), notFound);
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, { description: 'hint d', language: 'Rust' });
    expect(ctx.description).toBe('hint d');
    expect(ctx.language).toBe('Rust');
  });

  it('raw 전부 404이고 API도 404면 private', async () => {
    const f = fakeFetch(() => new Response('', { status: 404 }), notFound);
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch, {})).rejects.toMatchObject({ kind: 'private' });
  });

  it('API가 private: true면 private', async () => {
    const f = fakeFetch(() => json({ private: true, description: 'd' }), notFound);
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch, {})).rejects.toMatchObject({ kind: 'private' });
  });

  it('raw가 429면 github-rate-limited (API 호출 없음)', async () => {
    const f = fakeFetch(() => json({}), () => new Response('', { status: 429 }));
    const err = await fetchRepoContext(ref, f as unknown as typeof fetch, {}).catch((e) => e);
    expect(err.kind).toBe('github-rate-limited');
    expect(err.retryAfterSec).toBeUndefined();
    expect(urls(f).filter(isApi)).toHaveLength(0);
  });

  it('raw 429의 Retry-After 숫자 헤더를 retryAfterSec로, detail은 raw 상태', async () => {
    const f = fakeFetch(() => json({}), () => new Response('', { status: 429, headers: { 'Retry-After': '42' } }));
    const err = await fetchRepoContext(ref, f as unknown as typeof fetch, {}).catch((e) => e);
    expect(err.kind).toBe('github-rate-limited');
    expect(err.retryAfterSec).toBe(42);
    expect(err.detail).toBe('raw 429');
  });

  it('raw 403에 Retry-After가 없으면 retryAfterSec는 undefined, detail은 raw 403', async () => {
    const f = fakeFetch(() => json({}), () => new Response('', { status: 403 }));
    const err = await fetchRepoContext(ref, f as unknown as typeof fetch, {}).catch((e) => e);
    expect(err.retryAfterSec).toBeUndefined();
    expect(err.detail).toBe('raw 403');
  });

  it('hint가 있고 README가 200자 미만이면 lowInfo, API 호출 없음', async () => {
    const f = fakeFetch(() => json({}), () => new Response('[![ci](b.svg)](x)\n![logo](l.png)\nShort.'));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, { description: 'd', language: 'Go' });
    expect(ctx.lowInfo).toBe(true);
    expect(ctx.readme).toBe('Short.');
    expect(urls(f).filter(isApi)).toHaveLength(0);
  });

  it('raw가 403이면 github-rate-limited', async () => {
    const f = fakeFetch(() => json({}), () => new Response('', { status: 403 }));
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'github-rate-limited' });
  });

  it('raw가 그 밖의 오류 상태면 README 없이 API로 넘어간다', async () => {
    const f = fakeFetch(() => json({ description: 'api d' }), () => new Response('', { status: 500 }));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, {});
    expect(ctx.readme).toBe('');
    expect(urls(f).filter(isRaw)).toHaveLength(1);
    expect(ctx.description).toBe('api d');
  });

  it('hint 없이 README를 찾으면 API로 설명을 받는다', async () => {
    const f = fakeFetch(
      () => json({ description: 'api d', topics: ['t'], language: 'Go' }),
      () => new Response(`![x](y.png)\n${body}`),
    );
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch);
    expect(ctx).toEqual({ ref, description: 'api d', topics: ['t'], language: 'Go', readme: body.trim(), lowInfo: false });
    const calls = f.mock.calls as unknown as [string, RequestInit][];
    const repoCall = calls.find(([u]) => u === 'https://api.github.com/repos/o/r')!;
    expect(repoCall[1].headers).toMatchObject({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
    expect(calls.filter(([u]) => isApi(u))).toHaveLength(1);
  });

  it('rate limit이면 github-rate-limited와 남은 초', async () => {
    const reset = Math.floor(Date.now() / 1000) + 30;
    const limited = () =>
      new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } });
    const f = fakeFetch(limited, notFound);
    const err = await fetchRepoContext(ref, f as unknown as typeof fetch).catch((e) => e);
    expect(err.kind).toBe('github-rate-limited');
    expect(err.retryAfterSec).toBeGreaterThanOrEqual(29);
    expect(err.retryAfterSec).toBeLessThanOrEqual(30);
  });

  it('API 오류 상태면 unknown', async () => {
    const f = fakeFetch(() => new Response('', { status: 500 }), notFound);
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'unknown' });
  });

  it('네트워크 오류면 network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('fetchRepoContext 토큰', () => {
  const isRaw = (u: string) => u.startsWith('https://raw.githubusercontent.com/');
  const authOf = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;
  const spy = (repo: (init?: RequestInit) => Response) =>
    vi.fn(async (url: string, init?: RequestInit) => (isRaw(url) ? new Response('', { status: 404 }) : repo(init)));

  it('토큰이 있으면 API 요청에 Authorization 헤더를 붙인다', async () => {
    const f = spy(() => json({ description: 'd' }));
    await fetchRepoContext(ref, f as unknown as typeof fetch, {}, '  ghp_abc  ');
    const apiCall = f.mock.calls.find(([u]) => !isRaw(u))!;
    expect(authOf(apiCall[1])).toBe('Bearer ghp_abc');
  });

  it('raw 요청에는 토큰을 붙이지 않는다', async () => {
    const f = spy(() => json({ description: 'd' }));
    await fetchRepoContext(ref, f as unknown as typeof fetch, {}, 'ghp_abc');
    const rawCalls = f.mock.calls.filter(([u]) => isRaw(u));
    expect(rawCalls.length).toBeGreaterThan(0);
    for (const [, init] of rawCalls) expect(init).toBeUndefined();
  });

  it('토큰이 없으면 헤더가 없다', async () => {
    const f = spy(() => json({ description: 'd' }));
    await fetchRepoContext(ref, f as unknown as typeof fetch, {}, '   ');
    const apiCall = f.mock.calls.find(([u]) => !isRaw(u))!;
    expect(authOf(apiCall[1])).toBeUndefined();
  });

  it('토큰이 거부되면 토큰 없이 다시 요청한다', async () => {
    const f = spy((init) => (authOf(init) ? new Response('', { status: 401 }) : json({ description: 'ok' })));
    const ctx = await fetchRepoContext(ref, f as unknown as typeof fetch, {}, 'ghp_bad');
    expect(ctx.description).toBe('ok');
    const apiCalls = f.mock.calls.filter(([u]) => !isRaw(u));
    expect(apiCalls).toHaveLength(2);
    expect(authOf(apiCalls[1]![1])).toBeUndefined();
  });

  it('토큰이 있어도 private: true면 private', async () => {
    const f = spy(() => json({ private: true, description: 'd' }));
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch, {}, 'ghp_abc')).rejects.toMatchObject({ kind: 'private' });
  });

  it('토큰이 있어도 404면 private', async () => {
    const f = spy(() => new Response('', { status: 404 }));
    await expect(fetchRepoContext(ref, f as unknown as typeof fetch, {}, 'ghp_abc')).rejects.toMatchObject({ kind: 'private' });
  });

  it('loader는 로드할 때마다 토큰을 읽는다', async () => {
    fakeBrowser.reset();
    const f = spy(() => json({ description: 'd' }));
    const getToken = vi.fn(async () => 'ghp_live');
    const loader = createRepoContextLoader(f as unknown as typeof fetch, getToken);
    await loader.load({ owner: 'x', name: 'y' }, {});
    expect(getToken).toHaveBeenCalled();
    const apiCall = f.mock.calls.find(([u]) => !isRaw(u))!;
    expect(authOf(apiCall[1])).toBe('Bearer ghp_live');
  });
});

describe('createRepoContextLoader', () => {
  beforeEach(() => fakeBrowser.reset());

  it('같은 레포를 한 번만 가져온다(대소문자 무시)', async () => {
    const f = fakeFetch(() => json({ description: 'd' }), () => new Response('readme'));
    const loader = createRepoContextLoader(f as unknown as typeof fetch);
    loader.prefetch(ref);
    await loader.load({ owner: 'O', name: 'R' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('다른 loader에서도 성공한 컨텍스트를 재사용한다', async () => {
    const f = fakeFetch(() => json({ description: 'd' }), () => new Response('readme'));
    const firstLoader = createRepoContextLoader(f as unknown as typeof fetch);
    await firstLoader.load(ref);
    const secondLoader = createRepoContextLoader(f as unknown as typeof fetch);
    await secondLoader.load(ref);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('load와 prefetch가 hint를 넘긴다', async () => {
    const f = fakeFetch(() => json({}), () => new Response('readme'));
    const loader = createRepoContextLoader(f as unknown as typeof fetch);
    await expect(loader.load(ref, { description: 'hint d', language: 'Go' })).resolves.toMatchObject({
      description: 'hint d',
      language: 'Go',
    });
    expect(f).toHaveBeenCalledTimes(1);
    const other = createRepoContextLoader(f as unknown as typeof fetch);
    other.prefetch({ owner: 'a', name: 'b' }, { description: 'x' });
    await new Promise((r) => setTimeout(r, 0));
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('실패한 결과를 기억하지 않는다', async () => {
    let fail = true;
    const f = vi.fn(async (url: string) => {
      if (fail) throw new TypeError('Failed to fetch');
      return url.startsWith('https://raw.githubusercontent.com/')
        ? new Response('readme')
        : json({ description: 'd' });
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
