import { testApiKey } from '@/lib/gemini';
import { testGithubToken } from '@/lib/github';
import { messages, type Locale } from '@/lib/i18n';
import { apiKeyItem, githubTokenItem, modelItem } from '@/lib/settings';
import type { ModelId } from '@/lib/types';

export async function saveSettings(
  input: { apiKey: string; model: ModelId },
  deps: { test?: typeof testApiKey; locale?: Locale } = {},
): Promise<{ ok: true } | { ok: false; message: string }> {
  const m = messages(deps.locale ?? 'ko').options;
  const apiKey = input.apiKey.trim();
  if (!apiKey) return { ok: false, message: m.emptyKey };

  const result = await (deps.test ?? testApiKey)(apiKey, input.model);
  if (!result.ok) {
    const message =
      result.kind === 'invalid-key' ? m.invalidKey : result.kind === 'network' ? m.networkError : m.otherError;
    return { ok: false, message };
  }

  await apiKeyItem.setValue(apiKey);
  await modelItem.setValue(input.model);
  return { ok: true };
}

/** GitHub 토큰을 확인해 저장한다. 빈 값은 확인 없이 지운다. */
export async function saveGithubToken(
  token: string,
  deps: { test?: typeof testGithubToken; locale?: Locale } = {},
): Promise<{ ok: true; limit: number | null } | { ok: false; message: string }> {
  const m = messages(deps.locale ?? 'ko').options;
  const value = token.trim();
  if (!value) {
    await githubTokenItem.removeValue();
    return { ok: true, limit: null };
  }

  const result = await (deps.test ?? testGithubToken)(value);
  if (!result.ok) {
    const message =
      result.kind === 'invalid-key' ? m.tokenInvalid : result.kind === 'network' ? m.networkError : m.otherError;
    return { ok: false, message };
  }

  await githubTokenItem.setValue(value);
  return { ok: true, limit: result.limit };
}
