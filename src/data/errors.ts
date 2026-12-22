export type DataErrorCode =
  | 'storage-full'
  | 'storage-unavailable'
  | 'validation'
  | 'not-found'
  | 'conflict'
  | 'forbidden'
  /** The session ended (expired, signed out elsewhere, account disabled). Nothing was changed; sign in again. */
  | 'unauthenticated'
  | 'rate-limited'
  /** The server could not be reached (offline, DNS, blocked by CORS, timeout). */
  | 'network'
  | 'server'
  | 'too-large';

/** Errors every repository (demo or API) reports in the same shape, so screens handle them uniformly. */
export class DataError extends Error {
  readonly code: DataErrorCode;
  readonly fieldErrors?: Record<string, string>;
  /** Server reason for a conflict (version_conflict, media_in_use, last_administrator, self…). */
  readonly reason?: string;
  /** Seconds to wait, for rate-limited errors. */
  readonly retryAfter?: number;

  constructor(
    code: DataErrorCode,
    message: string,
    fieldErrors?: Record<string, string>,
    extra: { reason?: string; retryAfter?: number } = {},
  ) {
    super(message);
    this.name = 'DataError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.reason = extra.reason;
    this.retryAfter = extra.retryAfter;
  }
}

export const STORAGE_FULL_MESSAGE =
  'Browser storage is full, so this change was not saved. Remove some uploaded images from the media library, or reset the demo workspace in Settings.';

export function errorMessage(error: unknown): string {
  if (error instanceof DataError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

export function isQuotaError(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false;
  return (
    error.name === 'QuotaExceededError' ||
    error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error.code === 22 ||
    error.code === 1014
  );
}
