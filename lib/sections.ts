import type { Summary } from './types';

const LABEL = /^\s*(?:(?:[-*•]|\d+[.)]|#{1,6})\s*)?(?:\*\*)?(문제|해결|대상|problem|solution|audience)(?:\*\*)?[ \t]*[:：][ \t]*/gim;
const KEY: Record<string, keyof Summary> = {
  문제: 'problem',
  해결: 'solution',
  대상: 'audience',
  problem: 'problem',
  solution: 'solution',
  audience: 'audience',
};

export function parseSections(text: string): Partial<Summary> {
  const marks = [...text.matchAll(LABEL)];
  const out: Partial<Summary> = {};
  marks.forEach((m, i) => {
    const start = m.index! + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1]!.index! : text.length;
    const value = text.slice(start, end).replace(/\*\*/g, '').trim();
    out[KEY[m[1]!.toLowerCase()]!] = value;
  });
  return out;
}

export function isCompleteSummary(s: Partial<Summary>): s is Summary {
  return Boolean(s.problem && s.solution && s.audience);
}
