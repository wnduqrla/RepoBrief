import { SummarizeError } from './errors';
import { getCachedRepoContext, setCachedRepoContext } from './cache';
import type { RepoContext, RepoHint, RepoRef } from './types';

export const README_MAX_CHARS = 8000;
export const LOW_INFO_MIN_CHARS = 200;

const LONG_CODE_BLOCK_LINES = 10;
const TOC_TITLE = /^(table of contents|contents|목차)$/i;

function dropLongCodeBlocks(md: string): string {
  return md.replace(/^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm, (block, inner: string) => {
    const lines = inner.replace(/\n$/, '').split('\n').length;
    return lines > LONG_CODE_BLOCK_LINES ? '' : block;
  });
}

function dropTocSections(md: string): string {
  const out: string[] = [];
  let skipLevel: number | null = null;
  for (const line of md.split('\n')) {
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      if (skipLevel !== null && level <= skipLevel) skipLevel = null;
      if (skipLevel === null && TOC_TITLE.test(heading[2]!)) {
        skipLevel = level;
        continue;
      }
    }
    if (skipLevel === null) out.push(line);
  }
  return out.join('\n');
}

export function cleanReadme(markdown: string, maxChars: number = README_MAX_CHARS): string {
  let md = markdown.replace(/<!--[\s\S]*?-->/g, '');
  md = dropLongCodeBlocks(md);
  md = md.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '');
  md = md.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  md = md.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  md = dropTocSections(md);
  md = md.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  return md.trim().slice(0, maxChars);
}

const API = 'https://api.github.com/repos';
const RAW = 'https://raw.githubusercontent.com';
export const README_FILES = ['README.md', 'readme.md', 'Readme.md', 'README.MD', 'README.markdown', 'README.rst', 'README.txt', 'README'] as const;

function rateLimitError(res: Response): SummarizeError | null {
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    const retryAfterSec = Number.isFinite(reset) && reset > 0
      ? Math.max(0, reset - Math.floor(Date.now() / 1000))
      : undefined;
    return new SummarizeError('github-rate-limited', retryAfterSec);
  }
  return null;
}

/** raw.githubusercontent.com에서 README를 찾는다. 없으면 null. 403·429면 github-rate-limited. */
async function fetchRawReadme(ref: RepoRef, fetchFn: typeof fetch): Promise<string | null> {
  const base = `${RAW}/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}/HEAD`;
  for (const file of README_FILES) {
    const res = await fetchFn(`${base}/${file}`);
    if (res.ok) return cleanReadme(await res.text());
    if (res.status === 403 || res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const retryAfterSec = res.headers.get('retry-after') !== null && Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter : undefined;
      throw new SummarizeError('github-rate-limited', retryAfterSec, `raw ${res.status}`);
    }
    if (res.status !== 404) return null;
  }
  return null;
}

export async function fetchRepoContext(
  ref: RepoRef,
  fetchFn: typeof fetch = fetch,
  hint?: RepoHint,
  token?: string,
): Promise<RepoContext> {
  let readme: string | null;
  let repoRes: Response | null = null;
  try {
    readme = await fetchRawReadme(ref, fetchFn);
    if (readme !== null && hint) {
      return {
        ref,
        description: hint.description ?? '',
        topics: [],
        language: hint.language ?? null,
        readme,
        lowInfo: readme.length < LOW_INFO_MIN_CHARS,
      };
    }
    const url = `${API}/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const trimmed = token?.trim();
    if (trimmed) {
      repoRes = await fetchFn(url, { headers: { ...headers, Authorization: `Bearer ${trimmed}` } });
      // 만료·폐기된 토큰 때문에 요약이 막히면 안 되므로 토큰 없이 한 번 더 시도한다.
      if (repoRes.status === 401) repoRes = await fetchFn(url, { headers });
    } else {
      repoRes = await fetchFn(url, { headers });
    }
  } catch (e) {
    if (e instanceof TypeError) throw new SummarizeError('network');
    throw e;
  }

  const limited = rateLimitError(repoRes);
  if (limited) throw limited;
  if (repoRes.status === 404) throw new SummarizeError('private');
  if (!repoRes.ok) throw new SummarizeError('unknown');

  const repo = (await repoRes.json()) as {
    description?: string | null;
    topics?: string[];
    language?: string | null;
    private?: boolean;
  };
  if (repo.private === true) throw new SummarizeError('private');

  const text = readme ?? '';
  return {
    ref,
    description: repo.description ?? hint?.description ?? '',
    topics: repo.topics ?? [],
    language: repo.language ?? hint?.language ?? null,
    readme: text,
    lowInfo: text.length < LOW_INFO_MIN_CHARS,
  };
}

export function createRepoContextLoader(
  fetchFn: typeof fetch = fetch,
  getToken: () => Promise<string> = async () => '',
): {
  load(ref: RepoRef, hint?: RepoHint): Promise<RepoContext>;
  prefetch(ref: RepoRef, hint?: RepoHint): void;
} {
  const memo = new Map<string, Promise<RepoContext>>();

  function load(ref: RepoRef, hint?: RepoHint): Promise<RepoContext> {
    const key = `${ref.owner}/${ref.name}`.toLowerCase();
    let p = memo.get(key);
    if (!p) {
      p = (async () => {
        const cached = await getCachedRepoContext(ref).catch(() => null);
        if (cached) return cached;
        const token = await getToken().catch(() => '');
        const context = await fetchRepoContext(ref, fetchFn, hint, token);
        await setCachedRepoContext(ref, context).catch(() => {});
        return context;
      })();
      memo.set(key, p);
      p.catch(() => memo.delete(key));
    }
    return p;
  }

  return {
    load,
    prefetch(ref, hint) {
      load(ref, hint).catch(() => {});
    },
  };
}
