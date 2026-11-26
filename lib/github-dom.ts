import { SELECTORS } from './selectors';
import type { RepoRef } from './types';

export interface RepoTarget {
  ref: RepoRef;
  starControl: HTMLElement;
  panelHost: HTMLElement;
  kind: 'trending' | 'feed';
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
    targets.push({ ref: { owner: m[1]!, name: m[2]! }, starControl, panelHost, kind });
  }
  return targets;
}
