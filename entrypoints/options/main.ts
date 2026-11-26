import { clearCache } from '@/lib/cache';
import { MODELS } from '@/lib/models';
import { apiKeyItem, modelItem } from '@/lib/settings';
import type { ModelId } from '@/lib/types';
import { saveSettings } from './form';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const form = $<HTMLFormElement>('form');
const keyInput = $<HTMLInputElement>('apiKey');
const modelSelect = $<HTMLSelectElement>('model');
const saveBtn = $<HTMLButtonElement>('save');
const status = $<HTMLParagraphElement>('status');

for (const [id, { label }] of Object.entries(MODELS)) {
  modelSelect.append(new Option(label, id));
}

void (async () => {
  keyInput.value = await apiKeyItem.getValue();
  modelSelect.value = await modelItem.getValue();
})();

$('toggleKey').addEventListener('click', (e) => {
  const showing = keyInput.type === 'text';
  keyInput.type = showing ? 'password' : 'text';
  (e.currentTarget as HTMLButtonElement).textContent = showing ? '보기' : '숨기기';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  saveBtn.disabled = true;
  status.className = '';
  status.textContent = '확인하는 중…';
  const result = await saveSettings({ apiKey: keyInput.value, model: modelSelect.value as ModelId });
  saveBtn.disabled = false;
  status.className = result.ok ? 'ok' : 'err';
  status.textContent = result.ok
    ? '연결됐어요. 이제 GitHub 트렌딩이나 피드에서 요약 버튼을 눌러보세요.'
    : result.message;
});

$('clearCache').addEventListener('click', async () => {
  await clearCache();
  $('cacheStatus').textContent = '캐시를 비웠어요.';
});
