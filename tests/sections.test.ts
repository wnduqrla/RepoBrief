import { describe, expect, it } from 'vitest';
import { isCompleteSummary, parseSections } from '@/lib/sections';

describe('parseSections', () => {
  it('기본 형식', () => {
    expect(parseSections('문제: A\n해결: B\n대상: C')).toEqual({ problem: 'A', solution: 'B', audience: 'C' });
  });

  it('굵게·전각 콜론·머리말 허용', () => {
    expect(parseSections('요약입니다.\n**문제**: A\n**해결**：B\n대상 : C')).toEqual({ problem: 'A', solution: 'B', audience: 'C' });
  });

  it('스트리밍 중 부분 텍스트', () => {
    expect(parseSections('문제: A\n해결: 진행')).toEqual({ problem: 'A', solution: '진행' });
  });

  it('여러 줄 값은 이어진다', () => {
    expect(parseSections('문제: A\nB\n해결: C\n대상: D')).toEqual({ problem: 'A\nB', solution: 'C', audience: 'D' });
  });

  it('라벨이 없으면 빈 객체', () => {
    expect(parseSections('그냥 설명')).toEqual({});
  });

  it('하나라도 없으면 미완성', () => {
    expect(isCompleteSummary(parseSections('문제: A\n해결: B'))).toBe(false);
    expect(isCompleteSummary(parseSections('문제: A\n해결: B\n대상: C'))).toBe(true);
  });

  it('빈 값은 미완성', () => {
    expect(isCompleteSummary(parseSections('문제: A\n해결: B\n대상: '))).toBe(false);
  });
});

describe('parseSections: 목록·제목 접두어', () => {
  it('- / * / 1. / ### 접두어를 허용한다', () => {
    expect(parseSections('- 문제: A\n* **해결**: B\n1. 대상: C')).toEqual({ problem: 'A', solution: 'B', audience: 'C' });
    expect(parseSections('### 문제\n: A\n')).toEqual({});
    expect(parseSections('### 문제: A\n## 해결: B\n2) 대상: C')).toEqual({ problem: 'A', solution: 'B', audience: 'C' });
  });
});

describe('parseSections: 영어 라벨', () => {
  it('Problem/Solution/Audience (대소문자 무시)', () => {
    expect(parseSections('Problem: A\n**Solution**: B\n- audience: C')).toEqual({ problem: 'A', solution: 'B', audience: 'C' });
  });
});
