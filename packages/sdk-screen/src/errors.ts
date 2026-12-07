import type { ErrorCode } from '@capslock/protocol';

export class SdkError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'SdkError';
    this.code = code;
  }
}
