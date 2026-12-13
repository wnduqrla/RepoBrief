import './style.css';
import { icon, type IconName } from '@/components/icons';
import { logoMark } from '@/components/logo';
import { clearCache, countCached } from '@/lib/cache';
import { LOCALES, messages, type Locale } from '@/lib/i18n';
import { DEFAULT_MODEL, MODELS } from '@/lib/models';
import { apiKeyItem, autoSummaryItem, getLocale, githubTokenItem, languageItem, modelItem } from '@/lib/settings';
import type { ModelId } from '@/lib/types';
import { saveGithubToken, saveSettings } from './form';

type OptionsText = ReturnType<typeof messages>['options'];
type TextKey = { [K in keyof OptionsText]: OptionsText[K] extends string ? K : never }[keyof OptionsText];

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// data-icon 자리에 Octicon SVG를 넣는다.
for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  const svg = icon(el.dataset.icon as IconName, Number(el.dataset.size ?? 16));
  if (el.classList.contains('lead')) svg.classList.add('lead');
  el.replaceWith(svg);
}

// data-logo 자리에 RepoBrief 로고를 넣는다(값 = 크기 px).
for (const el of document.querySelectorAll<HTMLElement>('[data-logo]')) {
  el.replaceChildren(logoMark(Number(el.dataset.logo)));
}

const form = $<HTMLFormElement>('form');
const keyInput = $<HTMLInputElement>('apiKey');
const keyWrap = $('keyWrap');
const saveBtn = $<HTMLButtonElement>('save');
const languageSelect = $<HTMLSelectElement>('language');
const autoSummary = $<HTMLInputElement>('autoSummary');
const toggleKey = $<HTMLButtonElement>('toggleKey');
const tokenInput = $<HTMLInputElement>('githubToken');
const tokenWrap = $('tokenWrap');
const toggleToken = $<HTMLButtonElement>('toggleToken');
const saveToken = $<HTMLButtonElement>('saveToken');

let locale: Locale = 'ko';
let connected = false;
let saving = false;
let tokenSaving = false;
let tokenResult: Awaited<ReturnType<typeof saveGithubToken>> | null = null;
let lastResult: { ok: true } | { ok: false; message: string } | null = null;

$('version').textContent = `v${browser.runtime.getManifest().version}`;

for (const { id, label } of LOCALES) languageSelect.append(new Option(label, id));

/** 현재 언어로 화면의 모든 문구를 다시 채운다. */
function renderText() {
  const m = messages(locale).options;
  document.documentElement.lang = locale;
  document.title = `${m.appName} · ${m.settings}`;
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = m[el.dataset.i18n as TextKey];
  }
  for (const el of document.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) {
    el.placeholder = m[el.dataset.i18nPlaceholder as TextKey];
  }
  const keyLabel = keyInput.type === 'text' ? m.hideKey : m.showKey;
  toggleKey.setAttribute('aria-label', keyLabel);
  toggleKey.title = keyLabel;
  const tokenLabel = tokenInput.type === 'text' ? m.hideToken : m.showToken;
  toggleToken.setAttribute('aria-label', tokenLabel);
  toggleToken.title = tokenLabel;
  languageSelect.value = locale;
  // 처리방침도 설정 화면과 같은 언어로 연다.
  $<HTMLAnchorElement>('privacyLink').href = `/privacy.html?lang=${locale}`;
  renderStatus();
  renderModels(selectedModel());
  renderSaveButton();
  showResult(lastResult);
  renderTokenSave();
  showTokenResult(tokenResult);
  void refreshCacheCount();
}

function renderStatus() {
  const m = messages(locale).options;
  const label = document.createElement('span');
  label.className = connected ? 'Label Label--success' : 'Label';
  if (connected) label.append(icon('checkCircle', 12));
  label.append(connected ? m.connected : m.notConnected);
  $('statusLabel').replaceChildren(label);
}

function renderModels(selected: ModelId) {
  const t = messages(locale);
  const rows = (Object.keys(MODELS) as ModelId[]).map((id) => {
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
    title.append(MODELS[id].label);
    if (MODELS[id].recommended) {
      const badge = document.createElement('span');
      badge.className = 'Label Label--accent';
      badge.textContent = t.options.recommended;
      title.append(badge);
    }
    const desc = document.createElement('div');
    desc.className = 'radio-desc';
    desc.textContent = t.models[id].description;
    body.append(title, desc);
    row.append(input, body);
    return row;
  });
  $('models').replaceChildren(...rows);
}

function selectedModel(): ModelId {
  return (form.querySelector<HTMLInputElement>('input[name="model"]:checked')?.value as ModelId) ?? DEFAULT_MODEL;
}

function renderSaveButton() {
  const m = messages(locale).options;
  saveBtn.disabled = saving;
  if (saving) {
    const spin = document.createElement('span');
    spin.className = 'spin';
    saveBtn.replaceChildren(spin, m.saving);
  } else {
    saveBtn.replaceChildren(m.save);
  }
}

function showResult(result: typeof lastResult) {
  lastResult = result;
  // 키를 비워 둔 경우는 확인을 시도하지 않았으므로 배너 없이 입력칸 아래 안내만 보여준다.
  const tested = keyInput.value.trim() !== '';
  const failed = Boolean(result && !result.ok);
  $('flashOk').hidden = !result?.ok;
  $('flashErr').hidden = !(failed && tested);
  keyWrap.classList.toggle('invalid', failed);
  $('keyErr').hidden = !failed;
  $('keyCaption').hidden = failed;
  if (result && !result.ok) $('keyErrMsg').textContent = result.message;
}

function renderTokenSave() {
  const m = messages(locale).options;
  saveToken.disabled = tokenSaving;
  if (tokenSaving) {
    const spin = document.createElement('span');
    spin.className = 'spin';
    saveToken.replaceChildren(spin, m.saving);
  } else {
    saveToken.replaceChildren(m.tokenSave);
  }
}

function showTokenResult(result: typeof tokenResult) {
  tokenResult = result;
  const failed = Boolean(result && !result.ok);
  const saved = result?.ok === true;
  tokenWrap.classList.toggle('invalid', failed);
  $('tokenErr').hidden = !failed;
  $('tokenHint').hidden = failed;
  $('tokenOk').hidden = !saved;
  if (result && !result.ok) $('tokenErrMsg').textContent = result.message;
  if (result?.ok) {
    const o = messages(locale).options;
    $('tokenOk').textContent = result.limit === null ? o.tokenRemoved : o.tokenSaved(result.limit);
  }
}

async function refreshCacheCount() {
  $('cacheCount').textContent = messages(locale).options.cacheCount(await countCached());
}

void (async () => {
  const [key, model, auto, token] = await Promise.all([
    apiKeyItem.getValue(),
    modelItem.getValue(),
    autoSummaryItem.getValue(),
    githubTokenItem.getValue(),
  ]);
  tokenInput.value = token;
  autoSummary.checked = auto;
  locale = await getLocale();
  keyInput.value = key;
  connected = Boolean(key);
  renderModels(model);
  renderText();
})();

toggleKey.addEventListener('click', () => {
  keyInput.type = keyInput.type === 'text' ? 'password' : 'text';
  renderText();
});

keyInput.addEventListener('input', () => showResult(null));

toggleToken.addEventListener('click', () => {
  tokenInput.type = tokenInput.type === 'text' ? 'password' : 'text';
  renderText();
});

tokenInput.addEventListener('input', () => showTokenResult(null));

saveToken.addEventListener('click', async () => {
  showTokenResult(null);
  tokenSaving = true;
  renderTokenSave();
  const result = await saveGithubToken(tokenInput.value, { locale });
  tokenSaving = false;
  renderTokenSave();
  showTokenResult(result);
});

// 저장 버튼과 무관하게 바뀌는 즉시 저장한다.
autoSummary.addEventListener('change', () => void autoSummaryItem.setValue(autoSummary.checked));

languageSelect.addEventListener('change', async () => {
  locale = languageSelect.value as Locale;
  await languageItem.setValue(locale);
  renderText();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  showResult(null);
  saving = true;
  renderSaveButton();
  const result = await saveSettings({ apiKey: keyInput.value, model: selectedModel() }, { locale });
  saving = false;
  renderSaveButton();
  if (result.ok) {
    connected = true;
    renderStatus();
  }
  showResult(result);
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('clearCache').addEventListener('click', async () => {
  await clearCache();
  await refreshCacheCount();
});
