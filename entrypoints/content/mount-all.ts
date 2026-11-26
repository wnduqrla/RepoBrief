import { findRepoTargets, type RepoTarget } from '@/lib/github-dom';
import { MOUNTED_ATTR } from '@/lib/selectors';

/** 아직 버튼이 없는 레포 항목에만 mountOne을 호출하고, 새로 마운트한 개수를 돌려준다. */
export function mountAll(root: ParentNode, pathname: string, mountOne: (t: RepoTarget) => void): number {
  let count = 0;
  for (const target of findRepoTargets(root, pathname)) {
    if (target.panelHost.hasAttribute(MOUNTED_ATTR)) continue;
    target.panelHost.setAttribute(MOUNTED_ATTR, '1');
    mountOne(target);
    count++;
  }
  return count;
}
