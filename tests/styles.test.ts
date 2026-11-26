import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// WXT의 Shadow 루트에는 <html>/<body>가 없고 호스트는 all:initial(Times)로 초기화된다.
// 그래서 글꼴·색·크기는 우리 최상위 요소에 직접 지정해야 GitHub 글꼴(Mona Sans)을 따른다.
const css = readFileSync('components/styles.css', 'utf8');
const rule = (sel: string) => css.match(new RegExp(`(^|\\n)${sel.replace(/[.[\]]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[2] ?? '';

describe('styles.css', () => {
  it('html/body 규칙에 기대지 않는다', () => {
    expect(css).not.toMatch(/(^|\n)html,\s*body\s*\{/);
  });

  it('버튼과 패널이 GitHub 글꼴 스택을 직접 쓴다', () => {
    expect(rule('.grs-btn')).toContain('font-family: var(--grs-font)');
    expect(rule('.grs-panel')).toContain('font-family: var(--grs-font)');
    expect(rule('.grs-panel')).toContain('font-size: 14px');
    expect(rule('.grs-panel')).toContain('color: var(--grs-fg)');
    expect(css).toContain('--grs-font: var(--fontStack-sansSerif');
  });

  it('버튼 오른쪽에 Star와의 간격 8px', () => {
    expect(rule('.grs-btn')).toContain('margin-right: 8px');
  });
});
