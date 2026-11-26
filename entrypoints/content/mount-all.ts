import { findRepoTargets, type RepoTarget } from '@/lib/github-dom';
import { UI_TAGS } from '@/lib/selectors';

/**
 * 마운트한 항목은 WeakSet으로 기억한다. DOM 속성으로 표시하면 Turbo가 뒤로 가기용 스냅샷을
 * cloneNode로 만들 때 표시까지 복제되어, 복원된 화면에서 버튼이 사라진다.
 */
const mounted = new WeakSet<HTMLElement>();

/** 아직 버튼이 없는 레포 항목에만 mountOne을 호출하고, 새로 마운트한 개수를 돌려준다. */
export function mountAll(root: ParentNode, pathname: string, mountOne: (t: RepoTarget) => void): number {
  let count = 0;
  for (const target of findRepoTargets(root, pathname)) {
    if (mounted.has(target.panelHost)) continue;
    mounted.add(target.panelHost);
    // 스냅샷에서 복원된 항목에는 그림자 루트가 빠진 옛 호스트가 남아 있다.
    target.panelHost.querySelectorAll(UI_TAGS.join(',')).forEach((el) => el.remove());
    mountOne(target);
    count++;
  }
  return count;
}
