import { SELECTORS } from './selectors';
import type { RepoHint, RepoRef } from './types';

export interface RepoTarget {
  ref: RepoRef;
  starControl: HTMLElement;
  panelHost: HTMLElement;
  kind: 'trending' | 'feed';
  /** 카드에서 읽은 설명·언어. API 호출을 아끼는 데 쓴다. */
  hint?: RepoHint;
}

function readHint(panelHost: HTMLElement, kind: RepoTarget['kind']): RepoHint | undefined {
  const selector = kind === 'trending' ? SELECTORS.trendingDescription : SELECTORS.feedDescription;
  let description: string | undefined;
  for (const el of panelHost.querySelectorAll(selector)) {
    // 감싸는 div가 카드 전체 글자를 가져가지 않도록 글자만 있는 요소만 본다.
    if (el.childElementCount > 0 || el.closest(SELECTORS.starContainer)) continue;
    const text = el.textContent?.trim();
    if (text) {
      description = text;
      break;
    }
  }
  const language = panelHost.querySelector(SELECTORS.language)?.textContent?.trim() || null;
  if (!description && !language) return undefined;
  return { description, language };
}

const STAR_ACTION = /^\/([\w.-]+)\/([\w.-]+)\/(?:un)?star$/;

export function isSupportedPage(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/dashboard' ||
    pathname === '/feed' ||
    pathname === '/trending' ||
    pathname.startsWith('/trending/')
  );
}

export function findRepoTargets(root: ParentNode, pathname: string): RepoTarget[] {
  if (!isSupportedPage(pathname)) return [];
  const kind = pathname.startsWith('/trending') ? 'trending' : 'feed';
  const hostSelector = kind === 'trending' ? SELECTORS.trendingHost : SELECTORS.feedHost;

  const seen = new Set<HTMLElement>();
  const targets: RepoTarget[] = [];
  for (const starControl of root.querySelectorAll<HTMLElement>(SELECTORS.starContainer)) {
    const panelHost = starControl.closest<HTMLElement>(hostSelector);
    if (!panelHost || seen.has(panelHost)) continue;
    const action = starControl.querySelector(SELECTORS.starForm)?.getAttribute('action') ?? '';
    const m = STAR_ACTION.exec(action.split('?')[0]!);
    if (!m) continue;
    seen.add(panelHost);
    targets.push({ ref: { owner: m[1]!, name: m[2]! }, starControl, panelHost, kind, hint: readHint(panelHost, kind) });
  }
  return targets;
}
