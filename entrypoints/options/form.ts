import { testApiKey } from '@/lib/gemini';
import { messages, type Locale } from '@/lib/i18n';
import { apiKeyItem, modelItem } from '@/lib/settings';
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
