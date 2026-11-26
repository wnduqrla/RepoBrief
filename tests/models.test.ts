import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, MODELS } from '@/lib/models';

describe('MODELS', () => {
  it('표시 이름과 추천 표시(설명·한도 문구는 lib/i18n)', () => {
    expect(MODELS['gemini-3.1-flash-lite']).toMatchObject({ label: 'Gemini 3.1 Flash-Lite', recommended: true });
    expect(MODELS['gemini-3.8-flash']).toMatchObject({ label: 'Gemini 3.8 Flash', recommended: false });
    expect(MODELS[DEFAULT_MODEL].recommended).toBe(true);
  });
});
