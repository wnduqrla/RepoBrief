import type { ErrorKind } from './types';

export class SummarizeError extends Error {
  constructor(
    readonly kind: ErrorKind,
    readonly retryAfterSec?: number,
    /** 원인 진단용(HTTP 상태, 종료 이유 등). API 키는 절대 넣지 않는다. */
    readonly detail?: string,
  ) {
    super(kind);
    this.name = 'SummarizeError';
  }
}
