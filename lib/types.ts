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

/** 레포 페이지에서 읽은 설명·언어. 있으면 GitHub API 호출을 아낀다. */
export interface RepoHint {
  description?: string;
  language?: string | null;
}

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
  | { type: 'error'; kind: ErrorKind; retryAfterSec?: number; detail?: string }
  /** 자동 요청을 보내지 않았다(한도 멈춤). retryAfterSec이 없으면 다시 시도하지 않는다(키 없음). */
  | { type: 'paused'; retryAfterSec?: number };

/** auto: 화면에 보여서 자동으로 연 요청. 한도에 걸리면 멈춘다. */
export type SummarizeRequest = { type: 'summarize'; ref: RepoRef; hint?: RepoHint; auto?: boolean };

export type BgMessage = { type: 'prefetch'; ref: RepoRef; hint?: RepoHint } | { type: 'open-options' };

export const SUMMARIZE_PORT = 'grs-summarize';
