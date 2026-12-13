export type GithubTokenTest = { ok: true; limit: number } | { ok: false; kind: 'invalid-key' | 'network' | 'unknown' };

/** 토큰이 유효한지 api.github.com/rate_limit으로 확인한다. 토큰은 기록하지 않는다. */
export async function testGithubToken(token: string, fetchFn: typeof fetch = fetch): Promise<GithubTokenTest> {
  const t = token.trim();
  if (!/^[\x21-\x7e]+$/.test(t)) return { ok: false, kind: 'invalid-key' };
  try {
    const res = await fetchFn('https://api.github.com/rate_limit', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${t}`,
      },
    });
    if (res.status === 401) return { ok: false, kind: 'invalid-key' };
    if (!res.ok) return { ok: false, kind: 'unknown' };
    const data = (await res.json()) as { resources?: { core?: { limit?: number } } };
    const limit = data.resources?.core?.limit;
    return typeof limit === 'number' ? { ok: true, limit } : { ok: false, kind: 'unknown' };
  } catch (e) {
    return { ok: false, kind: e instanceof TypeError ? 'network' : 'unknown' };
  }
}
