import { cacheKey } from './cache';
import type { RepoRef, Summary } from './types';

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

export interface RepoBlock {
  text: string;
  closed: boolean;
}

/** `=== owner/repo ===`. 굵게(`**`)나 제목 표시(`###`)가 붙어도 인정한다. */
const SEPARATOR = /^\s*\**\s*(?:#{1,6}\s*)?\**\s*===\s*([\w.-]+)\/([\w.-]+)\s*===\s*\**\s*$/gm;

/**
 * 묶음 응답을 `=== owner/repo ===` 구분줄로 나눈다. refs에 없는 이름의 줄은 본문으로 둔다.
 * 레포가 하나뿐인데 구분줄이 없으면(모델이 세 줄만 썼다) 전체를 그 레포 블록으로 본다.
 */
export function splitBlocks(text: string, refs: RepoRef[]): Map<string, RepoBlock> {
  const known = new Set(refs.map(cacheKey));
  const marks = [...text.matchAll(SEPARATOR)]
    .map((m) => ({ key: cacheKey({ owner: m[1]!, name: m[2]! }), start: m.index!, end: m.index! + m[0].length }))
    .filter((m) => known.has(m.key));
  const out = new Map<string, RepoBlock>();
  if (!marks.length && refs.length === 1) {
    out.set(cacheKey(refs[0]!), { text: text.trim(), closed: false });
    return out;
  }
  marks.forEach((m, i) => {
    const next = marks[i + 1];
    out.set(m.key, { text: text.slice(m.end, next ? next.start : text.length).trim(), closed: Boolean(next) });
  });
  return out;
}
