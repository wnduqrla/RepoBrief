import { MODELS } from './models';
import type { Locale } from './i18n';
import type { ModelId, RepoContext, RepoRef } from './types';

/** 요약 출력 언어별 지시문. 새 언어를 추가하면 여기에도 한 항목을 더한다. */
export const SYSTEM_INSTRUCTIONS: Record<Locale, string> = {
  ko: `너는 GitHub 레포지토리를 한국 개발자에게 소개하는 요약가다.
입력에는 === owner/repo === 구분줄로 시작하는 레포 정보가 하나 이상 있다.
주어진 레포 정보만 근거로, 입력 순서대로 레포마다 아래 형식을 출력한다.
레포마다 먼저 입력에 적힌 구분줄(=== owner/repo ===)을 그대로 한 줄 쓰고, 이어서 세 줄을 쓴다.
=== owner/repo ===
문제: <이 프로젝트가 해결하려는 문제나 불편함>
해결: <그 문제를 푸는 방식>
대상: <이 프로젝트가 필요한 사람>
규칙:
- 각 항목은 한국어 1~2문장.
- README를 번역하지 말고, 이 레포가 나에게 필요한지 판단하는 데 필요한 핵심만 쓴다.
- 레포 이름, 라이브러리·제품 이름, 기술 용어 같은 고유명사는 원어 그대로 둔다.
- 주어진 정보에 없는 내용은 추측하지 않는다.
- 구분줄과 세 줄 외의 말(인사, 머리말, 마크다운 강조)은 쓰지 않는다.`,
  en: `You introduce GitHub repositories to developers.
The input has one or more repositories, each starting with a === owner/repo === separator line.
Using only the repository information given, output the format below for every repository, in input order.
For each repository, first write the separator line exactly as it appears in the input (=== owner/repo ===) on its own line, then these three lines.
=== owner/repo ===
Problem: <the problem or pain point this project addresses>
Solution: <how it solves that problem>
Audience: <who needs this project>
Rules:
- Each item is 1–2 sentences in English.
- Don't paraphrase the README; write only what someone needs to decide whether this repository is useful to them.
- Keep proper nouns (repository, library and product names, technical terms) as they are.
- Don't guess anything that isn't in the given information.
- Write nothing outside the separator line and the three lines (no greetings, preambles, or markdown emphasis).`,
};

const CONTEXT_LABELS: Record<Locale, { repo: string; description: string; topics: string; language: string; none: string; unknown: string; noReadme: string }> = {
  ko: { repo: '레포', description: '설명', topics: '토픽', language: '주 언어', none: '없음', unknown: '알 수 없음', noReadme: '(없음)' },
  en: { repo: 'Repository', description: 'Description', topics: 'Topics', language: 'Primary language', none: 'none', unknown: 'unknown', noReadme: '(none)' },
};

export interface GeminiRequestBody {
  systemInstruction: { parts: { text: string }[] };
  contents: { role: 'user'; parts: { text: string }[] }[];
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    thinkingConfig: { thinkingLevel: 'minimal' | 'low' };
  };
}

export function separatorLine(ref: RepoRef): string {
  return `=== ${ref.owner}/${ref.name} ===`;
}

function contextBlock(ctx: RepoContext, locale: Locale): string {
  const l = CONTEXT_LABELS[locale];
  return [
    separatorLine(ctx.ref),
    `${l.repo}: ${ctx.ref.owner}/${ctx.ref.name}`,
    `${l.description}: ${ctx.description || l.none}`,
    `${l.topics}: ${ctx.topics.length ? ctx.topics.join(', ') : l.none}`,
    `${l.language}: ${ctx.language ?? l.unknown}`,
    '',
    'README:',
    ctx.readme || l.noReadme,
  ].join('\n');
}

export function buildRequestBody(ctxs: RepoContext[], model: ModelId, locale: Locale): GeminiRequestBody {
  const text = ctxs.map((c) => contextBlock(c, locale)).join('\n\n');

  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS[locale] }] },
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 1024 + 400 * (ctxs.length - 1),
      thinkingConfig: { thinkingLevel: MODELS[model].thinkingLevel },
    },
  };
}
