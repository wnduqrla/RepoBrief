import { storage } from 'wxt/utils/storage';
import { detectLocale, type Locale } from './i18n';
import { DEFAULT_MODEL } from './models';
import type { ModelId } from './types';

export const apiKeyItem = storage.defineItem<string>('local:geminiApiKey', { fallback: '' });

export const modelItem = storage.defineItem<ModelId>('local:model', { fallback: DEFAULT_MODEL });

/** 사용자가 고른 언어. 고르지 않았으면 null이고 브라우저 언어를 따른다. */
export const languageItem = storage.defineItem<Locale | null>('local:language', { fallback: null });

export async function getLocale(browserLanguage: string = navigator.language): Promise<Locale> {
  return (await languageItem.getValue()) ?? detectLocale(browserLanguage);
}
