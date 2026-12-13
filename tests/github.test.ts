import { describe, expect, it, vi } from 'vitest';
import { testGithubToken } from '@/lib/github';

const asFetch = (f: unknown) => f as unknown as typeof fetch;

describe('testGithubToken', () => {
  it('rate_limit의 core.limit을 돌려준다', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ resources: { core: { limit: 5000 } } })));
    expect(await testGithubToken('  ghp_x  ', asFetch(f))).toEqual({ ok: true, limit: 5000 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/rate_limit');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer ghp_x');
    expect(headers.Accept).toBe('application/vnd.github+json');
  });

  it('401은 invalid-key', async () => {
    const f = vi.fn(async () => new Response('', { status: 401 }));
    expect(await testGithubToken('t', asFetch(f))).toEqual({ ok: false, kind: 'invalid-key' });
  });

  it('네트워크 오류는 network', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await testGithubToken('t', asFetch(f))).toEqual({ ok: false, kind: 'network' });
  });

  it('그 밖의 실패는 unknown', async () => {
    const f = vi.fn(async () => new Response('', { status: 500 }));
    expect(await testGithubToken('t', asFetch(f))).toEqual({ ok: false, kind: 'unknown' });
  });

  it('ASCII가 아닌 토큰은 요청 없이 invalid-key', async () => {
    const f = vi.fn(async () => new Response('{}'));
    expect(await testGithubToken('토큰ghp_x', asFetch(f))).toEqual({ ok: false, kind: 'invalid-key' });
    expect(await testGithubToken('ghp x', asFetch(f))).toEqual({ ok: false, kind: 'invalid-key' });
    expect(f).not.toHaveBeenCalled();
  });
});
