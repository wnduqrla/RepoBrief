import { describe, expect, it } from 'vitest';
import { logoMark } from '@/components/logo';

describe('logoMark', () => {
  it('세 줄은 글자색을 따르고(라이트·다크), 마침표는 호박색', () => {
    const svg = logoMark(24);
    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('viewBox')).toBe('0 0 256 256');
    const paths = [...svg.querySelectorAll('path')];
    expect(paths).toHaveLength(2);
    expect(paths[0]!.getAttribute('fill')).toBe('currentColor');
    expect(paths[1]!.getAttribute('fill')).toBe('#F5A524');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });
});
