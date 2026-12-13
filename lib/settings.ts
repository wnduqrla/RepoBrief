import { storage } from 'wxt/utils/storage';
import { detectLocale, type Locale } from './i18n';
import { DEFAULT_MODEL } from './models';
import type { ModelId } from './types';

export const apiKeyItem = storage.defineItem<string>('local:geminiApiKey', { fallback: '' });

/** 선택 사항인 GitHub 개인 액세스 토큰. api.github.com 요청에만 쓴다. */
export const githubTokenItem = storage.defineItem<string>('local:githubToken', { fallback: '' });

export const modelItem = storage.defineItem<ModelId>('local:model', { fallback: DEFAULT_MODEL });

/** 피드·트렌딩에서 보이는 레포를 버튼 없이 자동으로 요약할지. */
export const autoSummaryItem = storage.defineItem<boolean>('local:autoSummary', { fallback: false });

/** 사용자가 고른 언어. 고르지 않았으면 null이고 브라우저 언어를 따른다. */
export const languageItem = storage.defineItem<Locale | null>('local:language', { fallback: null });

export async function getLocale(browserLanguage: string = navigator.language): Promise<Locale> {
  return (await languageItem.getValue()) ?? detectLocale(browserLanguage);
}
