/** Media library model. Phase 2: `src` becomes a durable URL returned by the Laravel upload endpoint. */
export interface MediaItem {
  id: string;
  name: string;
  /** Public path (sample images) or a browser data URL (demo uploads). */
  src: string;
  alt: string;
  credit: string;
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  /** Generated illustrations from the approved Stride website package — not photographs. */
  illustrative: boolean;
  source: 'sample' | 'upload';
  uploadedAt: string;
}

export type MediaEdit = Pick<MediaItem, 'name' | 'alt' | 'credit'>;

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.webp';
/** Largest original file accepted (the planned Phase 2 limit too). */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Demo uploads are resized to fit browser storage. */
export const DEMO_MAX_DIMENSION = 1600;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
