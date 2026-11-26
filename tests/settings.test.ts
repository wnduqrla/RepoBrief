import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { apiKeyItem, modelItem } from '@/lib/settings';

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
});
