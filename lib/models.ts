import type { ModelId } from './types';

export const MODELS: Record<ModelId, { label: string; thinkingLevel: 'minimal' | 'low' }> = {
  'gemini-3.1-flash-lite': { label: 'Gemini 3.1 Flash-Lite', thinkingLevel: 'minimal' },
  'gemini-3.8-flash': { label: 'Gemini 3.8 Flash', thinkingLevel: 'low' },
};

export const DEFAULT_MODEL: ModelId = 'gemini-3.1-flash-lite';
