export interface RepoRef {
  owner: string;
  name: string;
}

export interface Summary {
  problem: string;
  solution: string;
  audience: string;
}

export type ModelId = 'gemini-3.1-flash-lite' | 'gemini-3.8-flash';

export interface RepoContext {
  ref: RepoRef;
  description: string;
  topics: string[];
  language: string | null;
  readme: string;
  lowInfo: boolean;
}

export type ErrorKind =
  | 'no-key'
  | 'invalid-key'
  | 'rate-limited'
  /** Gemini 서버 과부하(5xx). 잠깐 뒤 다시 하면 된다. */
  | 'busy'
  | 'github-rate-limited'
  | 'private'
  | 'network'
  | 'unknown';

export type SummarizeEvent =
  | { type: 'start'; model: ModelId }
  /** 지금까지 누적된 전체 텍스트 */
  | { type: 'delta'; text: string }
  | { type: 'done'; summary: Summary; model: ModelId; lowInfo: boolean; cached: boolean }
  | { type: 'error'; kind: ErrorKind; retryAfterSec?: number; detail?: string };

export type SummarizeRequest = { type: 'summarize'; ref: RepoRef };

export type BgMessage = { type: 'prefetch'; ref: RepoRef } | { type: 'open-options' };

export const SUMMARIZE_PORT = 'grs-summarize';
