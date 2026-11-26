import type { ModelId } from './types';

export interface ModelInfo {
  label: string;
  thinkingLevel: 'minimal' | 'low';
  /** 설정 화면 라디오 카드 설명 */
  description: string;
  recommended: boolean;
}

export const MODELS: Record<ModelId, ModelInfo> = {
  'gemini-3.1-flash-lite': {
    label: 'Gemini 3.1 Flash-Lite',
    thinkingLevel: 'minimal',
    description: '가장 빠르고 무료 한도가 넉넉해요. 목록을 훑으며 판단할 때 좋아요.',
    recommended: true,
  },
  'gemini-3.8-flash': {
    label: 'Gemini 3.8 Flash',
    thinkingLevel: 'low',
    description: '조금 더 꼼꼼하게 요약하지만 느리고 무료 한도가 적어요.',
    recommended: false,
  },
};

export const DEFAULT_MODEL: ModelId = 'gemini-3.1-flash-lite';
