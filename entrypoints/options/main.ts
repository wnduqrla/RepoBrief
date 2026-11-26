import './style.css';
import { icon, type IconName } from '@/components/icons';
import { clearCache, countCached } from '@/lib/cache';
import { DEFAULT_MODEL, MODELS } from '@/lib/models';
import { apiKeyItem, modelItem } from '@/lib/settings';
import type { ModelId } from '@/lib/types';
import { saveSettings } from './form';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// data-icon 자리에 Octicon SVG를 넣는다.
for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const svg = icon(el.dataset.icon as IconName, Number(el.dataset.size ?? 16));
  if (el.classList.contains('lead')) svg.classList.add('lead');
  el.replaceWith(svg);
}

const form = $<HTMLFormElement>('form');
const keyInput = $<HTMLInputElement>('apiKey');
const keyWrap = $('keyWrap');
const saveBtn = $<HTMLButtonElement>('save');

$('version').textContent = `v${browser.runtime.getManifest().version}`;

function renderStatus(connected: boolean) {
  const label = document.createElement('span');
  label.className = connected ? 'Label Label--success' : 'Label';
  if (connected) label.append(icon('checkCircle', 12));
  label.append(connected ? '연결됨' : '연결 안 됨');
  $('statusLabel').replaceChildren(label);
}

function renderModels(selected: ModelId) {
  const rows = (Object.keys(MODELS) as ModelId[]).map((id) => {
    const m = MODELS[id];
    const row = document.createElement('label');
    row.className = 'radio-row';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'model';
    input.value = id;
    input.checked = id === selected;
    const body = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'radio-title';
    title.append(m.label);
    if (m.recommended) {
      const badge = document.createElement('span');
      badge.className = 'Label Label--accent';
      badge.textContent = '추천';
      title.append(badge);
    }
    const desc = document.createElement('div');
    desc.className = 'radio-desc';
    desc.textContent = m.description;
    body.append(title, desc);
    row.append(input, body);
    return row;
  });
  $('models').replaceChildren(...rows);
}

function selectedModel(): ModelId {
  return (form.querySelector<HTMLInputElement>('input[name="model"]:checked')?.value as ModelId) ?? DEFAULT_MODEL;
}

function showResult(result: { ok: true } | { ok: false; message: string } | null) {
  // 키를 비워 둔 경우는 확인을 시도하지 않았으므로 배너 없이 입력칸 아래 안내만 보여준다.
  const tested = keyInput.value.trim() !== '';
  $('flashOk').hidden = !(result?.ok);
  $('flashErr').hidden = !(result && !result.ok && tested);
  keyWrap.classList.toggle('invalid', Boolean(result && !result.ok));
  $('keyErr').hidden = !(result && !result.ok);
  $('keyCaption').hidden = Boolean(result && !result.ok);
  if (result && !result.ok) {
    $('flashErrMsg').textContent = '키가 올바른지, 앞뒤에 공백이 없는지 확인해 주세요.';
    $('keyErrMsg').textContent = result.message;
  }
}

async function refreshCacheCount() {
  $('cacheCount').textContent = `요약한 레포 ${await countCached()}개`;
}

function setSaving(saving: boolean) {
  saveBtn.disabled = saving;
  if (saving) {
    const spin = document.createElement('span');
    spin.className = 'spin';
    saveBtn.replaceChildren(spin, '확인하는 중…');
  } else {
    saveBtn.replaceChildren('연결 테스트 후 저장');
  }
}

void (async () => {
  const [key, model] = await Promise.all([apiKeyItem.getValue(), modelItem.getValue()]);
  keyInput.value = key;
  renderStatus(Boolean(key));
  renderModels(model);
  await refreshCacheCount();
})();

$('toggleKey').addEventListener('click', (e) => {
  const showing = keyInput.type === 'text';
  keyInput.type = showing ? 'password' : 'text';
  const label = showing ? '키 보기' : '키 숨기기';
  const btn = e.currentTarget as HTMLButtonElement;
  btn.setAttribute('aria-label', label);
  btn.title = label;
});

keyInput.addEventListener('input', () => showResult(null));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  showResult(null);
  setSaving(true);
  const result = await saveSettings({ apiKey: keyInput.value, model: selectedModel() });
  setSaving(false);
  showResult(result);
  if (result.ok) renderStatus(true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('clearCache').addEventListener('click', async () => {
  await clearCache();
  await refreshCacheCount();
});
