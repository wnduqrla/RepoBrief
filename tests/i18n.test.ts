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
    expect(messages('ko').error('busy')).toBe('Gemini 서버가 지금 붐벼요. 잠시 후 다시 시도해 주세요.');
    expect(messages('en').error('busy')).toBe('Gemini is busy right now. Please try again in a moment.');
  });

  it('모델 카드에는 설명만 있고 한도 수치는 넣지 않는다(공식 수치가 없어서)', () => {
    for (const locale of ['ko', 'en'] as const) {
      for (const m of Object.values(messages(locale).models)) expect(Object.keys(m)).toEqual(['description']);
      expect(messages(locale).options).not.toHaveProperty('limitNote');
      expect(messages(locale).options).not.toHaveProperty('checkLimits');
    }
  });

  it('API 키 입력칸 안내는 특정 접두어를 가정하지 않는다', () => {
    expect(messages('ko').options.keyPlaceholder).toBe('Gemini API 키를 붙여넣으세요');
    expect(messages('en').options.keyPlaceholder).toBe('Paste your Gemini API key');
    expect(JSON.stringify(MESSAGES)).not.toContain('AIza');
  });

  it('자동 요약 설정 문구가 ko·en 모두 있다', () => {
    for (const locale of ['ko', 'en'] as const) {
      const o = messages(locale).options;
      for (const text of [o.autoSection, o.autoTitle, o.autoHint]) expect(text.trim()).not.toBe('');
    }
  });

  it('GitHub 토큰 문구가 ko·en에 있다', () => {
    for (const l of ['ko', 'en'] as const) {
      const o = messages(l).options;
      for (const k of ['tokenSection', 'tokenHint', 'tokenSave', 'tokenInvalid', 'getToken', 'tokenRemoved', 'showToken', 'hideToken'] as const) expect(o[k]).toBeTruthy();
      expect(o.tokenSaved(5000)).toContain('5,000');
    }
    expect(messages('ko').options.tokenRemoved).toBe('토큰을 지웠어요.');
    expect(messages('en').options.tokenRemoved).toBe('Token removed.');
    expect(messages('ko').options.showToken).toBe('토큰 보기');
    expect(messages('en').options.hideToken).toBe('Hide token');
    expect(messages('en').options.tokenInvalid).toBe("This token isn't valid.");
  });
});
