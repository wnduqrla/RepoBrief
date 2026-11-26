import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, MODELS } from '@/lib/models';

describe('MODELS', () => {
  it('설정 화면 라디오 카드용 설명과 추천 표시', () => {
    expect(MODELS['gemini-3.1-flash-lite']).toMatchObject({
      label: 'Gemini 3.1 Flash-Lite',
      recommended: true,
      description: '가장 빠르고 무료 한도가 넉넉해요. 목록을 훑으며 판단할 때 좋아요.',
    });
    expect(MODELS['gemini-3.8-flash']).toMatchObject({
      label: 'Gemini 3.8 Flash',
      recommended: false,
      description: '조금 더 꼼꼼하게 요약하지만 느리고 무료 한도가 적어요.',
    });
    expect(MODELS[DEFAULT_MODEL].recommended).toBe(true);
  });
});
