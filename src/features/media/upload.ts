import type { MediaUpload } from '@/data/repository';
import { ACCEPTED_TYPES, DEMO_MAX_DIMENSION, MAX_UPLOAD_BYTES, formatBytes, type MediaItem } from './model';

/**
 * Demo upload pipeline (browser only):
 * 1. type check by MIME/extension AND by the file's first bytes (a renamed file is rejected);
 * 2. size check (5 MB, the planned Phase 2 limit);
 * 3. decode, then resize to ≤1600px and re-encode so it fits browser storage.
 * API mode uses prepareApiUpload instead: same checks, then the original file goes to the Laravel upload endpoint.
 */
export class UploadError extends Error {}

const EXTENSIONS: Record<string, MediaItem['mimeType']> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function sniff(bytes: Uint8Array): MediaItem['mimeType'] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  const ascii = String.fromCharCode(...bytes.slice(0, 12));
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function checkFileBasics(file: File): void {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const declared = (ACCEPTED_TYPES as readonly string[]).includes(file.type) ? file.type : EXTENSIONS[ext];
  if (!declared || !EXTENSIONS[ext]) {
    throw new UploadError(`“${file.name}” isn’t a supported file type. Upload a JPG, PNG or WebP image.`);
  }
  if (file.size === 0) throw new UploadError(`“${file.name}” is empty.`);
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError(`“${file.name}” is ${formatBytes(file.size)}. Images must be ${formatBytes(MAX_UPLOAD_BYTES)} or smaller.`);
  }
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close?: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function nameFromFile(file: File): string {
  return file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 120) || 'Untitled image';
}

/**
 * API mode: the same checks (type by content, size, readable), then the ORIGINAL file is sent to the Stride server,
 * which validates it again and stores it. Nothing is resized or kept in the browser.
 */
export async function prepareApiUpload(file: File): Promise<MediaUpload> {
  checkFileBasics(file);
  const actual = sniff(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!actual) throw new UploadError(`“${file.name}” doesn’t appear to be a valid JPG, PNG or WebP image.`);
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new UploadError(`“${file.name}” couldn’t be read. The file may be damaged.`);
  }
  const { width, height } = decoded;
  decoded.close?.();
  if (width < 50 || height < 50) throw new UploadError(`“${file.name}” is too small (${width}×${height}). Images must be at least 50 pixels wide and tall.`);
  if (width > 6000 || height > 6000) throw new UploadError(`“${file.name}” is too large (${width}×${height}). Images can be at most 6000 pixels on each side.`);
  return { name: nameFromFile(file), src: '', alt: '', credit: '', width, height, mimeType: actual, sizeBytes: file.size, file };
}

export async function prepareUpload(file: File): Promise<MediaUpload> {
  checkFileBasics(file);
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const actual = sniff(head);
  if (!actual) throw new UploadError(`“${file.name}” doesn’t appear to be a valid JPG, PNG or WebP image.`);

  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new UploadError(`“${file.name}” couldn’t be read. The file may be damaged.`);
  }

  const scale = Math.min(1, DEMO_MAX_DIMENSION / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new UploadError('This browser couldn’t process the image.');
  ctx.drawImage(decoded.source, 0, 0, width, height);
  decoded.close?.();

  let src = canvas.toDataURL('image/webp', 0.82);
  let mimeType: MediaItem['mimeType'] = 'image/webp';
  if (!src.startsWith('data:image/webp')) {
    src = canvas.toDataURL('image/jpeg', 0.85);
    mimeType = 'image/jpeg';
  }
  const sizeBytes = Math.round(((src.length - src.indexOf(',') - 1) * 3) / 4);

  return {
    name: nameFromFile(file),
    src,
    alt: '',
    credit: '',
    width,
    height,
    mimeType,
    sizeBytes,
  };
}
