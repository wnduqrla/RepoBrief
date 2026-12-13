import { describe, expect, it } from 'vitest';
import { isCompleteSummary, parseSections, splitBlocks } from '@/lib/sections';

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

describe('splitBlocks', () => {
  const refs = [
    { owner: 'a', name: 'x' },
    { owner: 'b', name: 'y' },
  ];

  it('구분줄로 레포별 텍스트를 나눈다', () => {
    const m = splitBlocks('=== a/x ===\n문제: A\n해결: B\n대상: C\n=== b/y ===\n문제: D', refs);
    expect(m.get('a/x')!.text).toBe('문제: A\n해결: B\n대상: C');
    expect(m.get('b/y')!.text).toBe('문제: D');
  });

  it('다음 구분줄이 오면 앞 블록은 closed', () => {
    expect(splitBlocks('=== a/x ===\n문제: A\n=== b/y ===\n문제: D', refs).get('a/x')!.closed).toBe(true);
  });

  it('마지막 블록은 closed가 아니다', () => {
    expect(splitBlocks('=== a/x ===\n문제: A\n=== b/y ===\n문제: D', refs).get('b/y')!.closed).toBe(false);
  });

  it('대소문자·굵게·공백이 달라도 매핑한다', () => {
    const m = splitBlocks('  **=== A/X ===**  \n문제: A\n\n=== B/Y ===  \n문제: D', refs);
    expect(m.get('a/x')!.text).toBe('문제: A');
    expect(m.get('b/y')!.text).toBe('문제: D');
  });

  it('모르는 이름의 === 줄은 본문으로 둔다', () => {
    const m = splitBlocks('=== a/x ===\n문제: A\n=== q/w ===\n해결: B', refs);
    expect(m.get('a/x')!.text).toBe('문제: A\n=== q/w ===\n해결: B');
    expect(m.get('a/x')!.closed).toBe(false);
    expect(m.has('q/w')).toBe(false);
  });

  it('레포가 하나면 구분줄이 없어도 그 레포 블록', () => {
    const one = [{ owner: 'a', name: 'x' }];
    const m = splitBlocks('\n문제: A\n해결: B\n대상: C\n', one);
    expect(m.get('a/x')).toEqual({ text: '문제: A\n해결: B\n대상: C', closed: false });
    // 구분줄이 있으면 그대로 그 뒤만 블록
    expect(splitBlocks('머리말\n=== a/x ===\n문제: A', one).get('a/x')!.text).toBe('문제: A');
    // 레포가 둘이면 구분줄 없는 응답을 어느 레포에도 주지 않는다
    expect(splitBlocks('문제: A\n해결: B\n대상: C', refs).size).toBe(0);
  });

  it('제목 표시가 붙은 구분줄도 인정한다', () => {
    const m = splitBlocks('### === a/x ===\n문제: A\n## **=== b/y ===**\n문제: D', refs);
    expect(m.get('a/x')).toEqual({ text: '문제: A', closed: true });
    expect(m.get('b/y')).toEqual({ text: '문제: D', closed: false });
  });

  it('순서가 바뀌어도 이름으로 매핑한다', () => {
    const m = splitBlocks('=== b/y ===\n문제: D\n=== a/x ===\n문제: A', refs);
    expect(m.get('a/x')!.text).toBe('문제: A');
    expect(m.get('b/y')!.text).toBe('문제: D');
    expect(m.get('b/y')!.closed).toBe(true);
  });
});
