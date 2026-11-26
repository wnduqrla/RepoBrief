import { describe, expect, it } from 'vitest';
import { detectLocale, LOCALES, messages, MESSAGES } from '@/lib/i18n';

const keysDeep = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keysDeep(v, `${p}${k}.`) : [`${p}${k}`])).sort();

describe('i18n', () => {
  it('지원 언어는 한국어·영어', () => {
    expect(LOCALES).toEqual([
      { id: 'ko', label: '한국어' },
      { id: 'en', label: 'English' },
    ]);
  });

  it('모든 언어가 같은 문구 키를 가진다(새 언어 추가 시 빠진 문구 방지)', () => {
    expect(keysDeep(MESSAGES.en)).toEqual(keysDeep(MESSAGES.ko));
  });

  it('브라우저 언어로 기본값을 정한다', () => {
    expect(detectLocale('ko-KR')).toBe('ko');
    expect(detectLocale('ko')).toBe('ko');
    expect(detectLocale('en-US')).toBe('en');
    expect(detectLocale('ja-JP')).toBe('en');
    expect(detectLocale('')).toBe('en');
  });

  it('요약 라벨과 버튼', () => {
    expect(messages('ko').labels).toEqual({ problem: '문제', solution: '해결', audience: '대상' });
    expect(messages('en').labels).toEqual({ problem: 'Problem', solution: 'Solution', audience: 'Audience' });
    expect(messages('ko').summarize).toBe('요약');
    expect(messages('en').summarize).toBe('Summarize');
  });

  it('오류 문구(재시도 초 포함)', () => {
    expect(messages('ko').error('rate-limited', 37)).toBe('오늘 무료 한도를 다 썼거나 잠시 너무 많이 요청했어요. 37초 뒤에 다시 시도해 주세요.');
    expect(messages('en').error('rate-limited', 37)).toBe("You've hit the free limit or sent too many requests. Try again in 37s.");
    expect(messages('en').error('private')).toBe("Private repositories aren't supported.");
    expect(messages('en').error('github-rate-limited')).toBe('GitHub rate limit reached. Try again shortly.');
  });

  it('모델 카드에 무료 한도를 적는다', () => {
    expect(messages('ko').models['gemini-3.1-flash-lite'].limit).toBe('무료 한도: 하루 약 500회 · 분당 약 10회');
    expect(messages('ko').models['gemini-3.8-flash'].limit).toBe('무료 한도: 하루 약 20회 · 분당 약 5회');
    expect(messages('en').models['gemini-3.1-flash-lite'].limit).toBe('Free tier: about 500 per day · 10 per minute');
    expect(messages('en').models['gemini-3.8-flash'].limit).toBe('Free tier: about 20 per day · 5 per minute');
  });

  it('API 키 입력칸 안내는 특정 접두어를 가정하지 않는다', () => {
    expect(messages('ko').options.keyPlaceholder).toBe('Gemini API 키를 붙여넣으세요');
    expect(messages('en').options.keyPlaceholder).toBe('Paste your Gemini API key');
    expect(JSON.stringify(MESSAGES)).not.toContain('AIza');
  });
});
