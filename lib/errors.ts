import type { ErrorKind } from './types';

export class SummarizeError extends Error {
  constructor(
    readonly kind: ErrorKind,
    readonly retryAfterSec?: number,
  ) {
    super(kind);
    this.name = 'SummarizeError';
  }
}
