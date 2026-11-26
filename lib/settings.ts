import { storage } from 'wxt/utils/storage';
import { DEFAULT_MODEL } from './models';
import type { ModelId } from './types';

export const apiKeyItem = storage.defineItem<string>('local:geminiApiKey', { fallback: '' });

export const modelItem = storage.defineItem<ModelId>('local:model', { fallback: DEFAULT_MODEL });
