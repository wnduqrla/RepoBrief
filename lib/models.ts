import type { ModelId } from './types';

export interface ModelInfo {
  label: string;
  thinkingLevel: 'minimal' | 'low';
  /** 설정 화면에서 '추천' 표시. 설명·한도 문구는 lib/i18n.ts */
  recommended: boolean;
}

export const MODELS: Record<ModelId, ModelInfo> = {
  'gemini-3.1-flash-lite': {
    label: 'Gemini 3.1 Flash-Lite',
    thinkingLevel: 'minimal',
    recommended: true,
  },
  'gemini-3.8-flash': {
    label: 'Gemini 3.8 Flash',
    thinkingLevel: 'low',
    recommended: false,
  },
};

export const DEFAULT_MODEL: ModelId = 'gemini-3.1-flash-lite';
