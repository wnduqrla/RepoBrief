import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { apiKeyItem, autoSummaryItem, getLocale, languageItem, modelItem } from '@/lib/settings';

describe('settings', () => {
  beforeEach(() => fakeBrowser.reset());

  it('모델 기본값은 flash-lite', async () => {
    expect(await modelItem.getValue()).toBe('gemini-3.1-flash-lite');
  });

  it('API 키는 local 영역에 저장된다', async () => {
    await apiKeyItem.setValue('k');
    expect(await fakeBrowser.storage.local.get('geminiApiKey')).toEqual({ geminiApiKey: 'k' });
    expect(await fakeBrowser.storage.sync.get(null)).toEqual({});
  });

  it('언어를 정하지 않았으면 브라우저 언어를 따른다', async () => {
    expect(await languageItem.getValue()).toBeNull();
    expect(await getLocale('ko-KR')).toBe('ko');
    expect(await getLocale('en-GB')).toBe('en');
  });

  it('정한 언어가 있으면 그것을 쓴다', async () => {
    await languageItem.setValue('en');
    expect(await getLocale('ko-KR')).toBe('en');
  });

  it('자동 요약 기본값은 꺼짐', async () => {
    expect(await autoSummaryItem.getValue()).toBe(false);
  });
});
