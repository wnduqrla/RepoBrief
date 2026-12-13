import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { saveGithubToken, saveSettings } from '@/entrypoints/options/form';
import { apiKeyItem, githubTokenItem, modelItem } from '@/lib/settings';

describe('saveSettings', () => {
  beforeEach(() => fakeBrowser.reset());

  it('빈 키는 저장 안 함', async () => {
    const test = vi.fn();
    expect(await saveSettings({ apiKey: '  ', model: 'gemini-3.1-flash-lite' }, { test })).toEqual({
      ok: false,
      message: 'API 키를 입력해 주세요.',
    });
    expect(test).not.toHaveBeenCalled();
  });

  it('테스트 실패면 저장 안 함', async () => {
    const test = vi.fn(async () => ({ ok: false as const, kind: 'invalid-key' as const }));
    expect(await saveSettings({ apiKey: 'bad', model: 'gemini-3.1-flash-lite' }, { test })).toEqual({
      ok: false,
      message: '키가 올바르지 않아요. 다시 확인해 주세요.',
    });
    expect(await apiKeyItem.getValue()).toBe('');
  });

  it('네트워크 실패 문구', async () => {
    const test = vi.fn(async () => ({ ok: false as const, kind: 'network' as const }));
    expect(await saveSettings({ apiKey: 'k', model: 'gemini-3.1-flash-lite' }, { test })).toEqual({
      ok: false,
      message: '네트워크 오류로 확인하지 못했어요.',
    });
  });

  it('그 밖의 실패 문구', async () => {
    const test = vi.fn(async () => ({ ok: false as const, kind: 'rate-limited' as const }));
    expect(await saveSettings({ apiKey: 'k', model: 'gemini-3.1-flash-lite' }, { test })).toEqual({
      ok: false,
      message: '확인 중 문제가 생겼어요.',
    });
  });

  it('성공하면 trim한 키와 모델 저장', async () => {
    const test = vi.fn(async () => ({ ok: true as const }));
    expect(await saveSettings({ apiKey: ' k ', model: 'gemini-3.8-flash' }, { test })).toEqual({ ok: true });
    expect(test).toHaveBeenCalledWith('k', 'gemini-3.8-flash');
    expect(await apiKeyItem.getValue()).toBe('k');
    expect(await modelItem.getValue()).toBe('gemini-3.8-flash');
  });

  it('영어 문구', async () => {
    const test = vi.fn(async () => ({ ok: false as const, kind: 'invalid-key' as const }));
    expect(await saveSettings({ apiKey: 'bad', model: 'gemini-3.1-flash-lite' }, { test, locale: 'en' })).toEqual({
      ok: false,
      message: 'This key is invalid. Please check it.',
    });
  });
});

describe('saveGithubToken', () => {
  beforeEach(() => fakeBrowser.reset());

  it('빈 토큰은 확인 없이 지운다', async () => {
    await githubTokenItem.setValue('old');
    const test = vi.fn();
    expect(await saveGithubToken('  ', { test })).toEqual({ ok: true, limit: null });
    expect(test).not.toHaveBeenCalled();
    expect(await githubTokenItem.getValue()).toBe('');
  });

  it('확인 성공이면 저장하고 limit을 돌려준다', async () => {
    const test = vi.fn(async () => ({ ok: true as const, limit: 5000 }));
    expect(await saveGithubToken(' ghp_x ', { test })).toEqual({ ok: true, limit: 5000 });
    expect(test).toHaveBeenCalledWith('ghp_x');
    expect(await githubTokenItem.getValue()).toBe('ghp_x');
  });

  it('invalid-key면 저장하지 않는다', async () => {
    await githubTokenItem.setValue('old');
    const test = vi.fn(async () => ({ ok: false as const, kind: 'invalid-key' as const }));
    expect(await saveGithubToken('bad', { test })).toEqual({ ok: false, message: '토큰이 올바르지 않아요.' });
    expect(await githubTokenItem.getValue()).toBe('old');
  });

  it('네트워크 실패면 저장하지 않고 안내한다', async () => {
    const test = vi.fn(async () => ({ ok: false as const, kind: 'network' as const }));
    expect(await saveGithubToken('t', { test })).toEqual({ ok: false, message: '네트워크 오류로 확인하지 못했어요.' });
    expect(await githubTokenItem.getValue()).toBe('');
  });
});
