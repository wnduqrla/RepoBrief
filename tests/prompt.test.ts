import { describe, expect, it } from 'vitest';
import { buildRequestBody, SYSTEM_INSTRUCTION } from '@/lib/prompt';

const ctx = { ref: { owner: 'o', name: 'r' }, description: 'd', topics: ['x', 'y'], language: null, readme: '', lowInfo: true };

describe('buildRequestBody', () => {
  it('본문에 레포 정보와 README', () => {
    const b = buildRequestBody(ctx, 'gemini-3.1-flash-lite');
    expect(b.contents).toEqual([{ role: 'user', parts: [{ text: '레포: o/r\n설명: d\n토픽: x, y\n주 언어: 알 수 없음\n\nREADME:\n(없음)' }] }]);
    expect(b.generationConfig).toEqual({ temperature: 0.3, maxOutputTokens: 1024, thinkingConfig: { thinkingLevel: 'minimal' } });
    expect(b.systemInstruction.parts[0]!.text).toBe(SYSTEM_INSTRUCTION);
  });

  it('비어 있는 설명·토픽은 없음, README는 그대로', () => {
    const b = buildRequestBody({ ...ctx, description: '', topics: [], language: 'Go', readme: '본문' }, 'gemini-3.1-flash-lite');
    expect(b.contents[0]!.parts[0]!.text).toBe('레포: o/r\n설명: 없음\n토픽: 없음\n주 언어: Go\n\nREADME:\n본문');
  });

  it('flash는 thinkingLevel low', () => {
    expect(buildRequestBody(ctx, 'gemini-3.8-flash').generationConfig.thinkingConfig.thinkingLevel).toBe('low');
  });

  it('시스템 지시문에 세 라벨과 규칙', () => {
    expect(SYSTEM_INSTRUCTION).toContain('문제: <이 프로젝트가 해결하려는 문제나 불편함>');
    expect(SYSTEM_INSTRUCTION).toContain('고유명사는 원어 그대로 둔다');
  });
});
