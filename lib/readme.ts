import { SummarizeError } from './errors';
import { getCachedRepoContext, setCachedRepoContext } from './cache';
import type { RepoContext, RepoRef } from './types';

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
const README_FILES = ['README.md', 'README.MD', 'README.markdown', 'README.rst', 'README.txt', 'README'] as const;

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

export async function fetchRepoContext(ref: RepoRef, fetchFn: typeof fetch = fetch): Promise<RepoContext> {
  const base = `${API}/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}`;
  let repoRes: Response;
  try {
    repoRes = await fetchFn(base, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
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
    default_branch?: string;
  };
  let readme = '';
  if (repo.default_branch) {
    const branch = repo.default_branch.split('/').map(encodeURIComponent).join('/');
    const readmeBase = `${RAW}/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.name)}/${branch}`;
    try {
      for (const file of README_FILES) {
        const readmeRes = await fetchFn(`${readmeBase}/${file}`);
        if (readmeRes.ok) {
          readme = cleanReadme(await readmeRes.text());
          break;
        }
        if (readmeRes.status !== 404) break;
      }
    } catch (e) {
      if (e instanceof TypeError) throw new SummarizeError('network');
      throw e;
    }
  }

  return {
    ref,
    description: repo.description ?? '',
    topics: repo.topics ?? [],
    language: repo.language ?? null,
    readme,
    lowInfo: readme.length < LOW_INFO_MIN_CHARS,
  };
}

export function createRepoContextLoader(fetchFn: typeof fetch = fetch): {
  load(ref: RepoRef): Promise<RepoContext>;
  prefetch(ref: RepoRef): void;
} {
  const memo = new Map<string, Promise<RepoContext>>();

  function load(ref: RepoRef): Promise<RepoContext> {
    const key = `${ref.owner}/${ref.name}`.toLowerCase();
    let p = memo.get(key);
    if (!p) {
      p = (async () => {
        const cached = await getCachedRepoContext(ref).catch(() => null);
        if (cached) return cached;
        const context = await fetchRepoContext(ref, fetchFn);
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
    prefetch(ref) {
      load(ref).catch(() => {});
    },
  };
}
