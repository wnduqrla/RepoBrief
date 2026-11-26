import { MODELS } from './models';
import type { ModelId, RepoContext } from './types';

export const SYSTEM_INSTRUCTION = `너는 GitHub 레포지토리를 한국 개발자에게 소개하는 요약가다.
주어진 레포 정보만 근거로, 아래 형식 그대로 세 줄만 출력한다.
문제: <이 프로젝트가 해결하려는 문제나 불편함>
해결: <그 문제를 푸는 방식>
대상: <이 프로젝트가 필요한 사람>
규칙:
- 각 항목은 한국어 1~2문장.
- README를 번역하지 말고, 이 레포가 나에게 필요한지 판단하는 데 필요한 핵심만 쓴다.
- 레포 이름, 라이브러리·제품 이름, 기술 용어 같은 고유명사는 원어 그대로 둔다.
- 주어진 정보에 없는 내용은 추측하지 않는다.
- 형식 외의 말(인사, 머리말, 마크다운 강조)은 쓰지 않는다.`;

export interface GeminiRequestBody {
  systemInstruction: { parts: { text: string }[] };
  contents: { role: 'user'; parts: { text: string }[] }[];
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    thinkingConfig: { thinkingLevel: 'minimal' | 'low' };
  };
}

export function buildRequestBody(ctx: RepoContext, model: ModelId): GeminiRequestBody {
  const text = [
    `레포: ${ctx.ref.owner}/${ctx.ref.name}`,
    `설명: ${ctx.description || '없음'}`,
    `토픽: ${ctx.topics.length ? ctx.topics.join(', ') : '없음'}`,
    `주 언어: ${ctx.language ?? '알 수 없음'}`,
    '',
    'README:',
    ctx.readme || '(없음)',
  ].join('\n');

  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 1024,
      thinkingConfig: { thinkingLevel: MODELS[model].thinkingLevel },
    },
  };
}
