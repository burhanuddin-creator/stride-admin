export type DataErrorCode =
  | 'storage-full'
  | 'storage-unavailable'
  | 'validation'
  | 'not-found'
  | 'conflict'
  | 'forbidden';

/** Errors every repository (demo or API) reports in the same shape, so screens handle them uniformly. */
export class DataError extends Error {
  readonly code: DataErrorCode;
  readonly fieldErrors?: Record<string, string>;

  constructor(code: DataErrorCode, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'DataError';
    this.code = code;
    this.fieldErrors = fieldErrors;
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
