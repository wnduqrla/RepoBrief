import { testApiKey } from '@/lib/gemini';
import { apiKeyItem, modelItem } from '@/lib/settings';
import type { ModelId } from '@/lib/types';

export async function saveSettings(
  input: { apiKey: string; model: ModelId },
  deps: { test?: typeof testApiKey } = {},
): Promise<{ ok: true } | { ok: false; message: string }> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) return { ok: false, message: 'API 키를 입력해 주세요.' };

  const result = await (deps.test ?? testApiKey)(apiKey, input.model);
  if (!result.ok) {
    const message =
      result.kind === 'invalid-key'
        ? '키가 올바르지 않아요. 다시 확인해 주세요.'
        : result.kind === 'network'
          ? '네트워크 오류로 확인하지 못했어요.'
          : '확인 중 문제가 생겼어요.';
    return { ok: false, message };
  }

  await apiKeyItem.setValue(apiKey);
  await modelItem.setValue(input.model);
  return { ok: true };
}
