import type { MediaItem } from '@/features/media/model';

/**
 * Body images carry data-media-id. Uploaded images are data URLs, so storing them inside every article that uses
 * them would multiply their size; the stored HTML keeps only the reference and the src is filled back in on load.
 * Browser-only (DOMParser).
 */
function transformImages(html: string, fn: (img: HTMLImageElement) => void): string {
  if (!html.includes('data-media-id')) return html;
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  doc.querySelectorAll<HTMLImageElement>('img[data-media-id]').forEach(fn);
  return doc.body.innerHTML;
}

export function stripEmbeddedSources(html: string): string {
  return transformImages(html, (img) => {
    if ((img.getAttribute('src') ?? '').startsWith('data:')) img.setAttribute('src', '');
  });
}

export function fillMediaSources(html: string, media: MediaItem[]): string {
  return transformImages(html, (img) => {
    const item = media.find((m) => m.id === img.getAttribute('data-media-id'));
    if (item) img.setAttribute('src', item.src);
  });
}
