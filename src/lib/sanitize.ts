import DOMPurify from 'dompurify';
import { APP } from '@/config/app';
import { isSafeContentHref } from './url';

/**
 * Sanitises article HTML before it is rendered (preview) or stored. Only the formatting the editor can produce is
 * kept; scripts, event handlers, styles, iframes and unsafe URLs are removed. Browser-only (DOMPurify needs a DOM).
 */
const ALLOWED_TAGS = ['p', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'br'];
const ALLOWED_ATTR = ['href', 'target', 'rel', 'src', 'alt', 'title', 'data-media-id'];

let hooked = false;

function ensureHooks() {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (!isSafeContentHref(href)) {
        node.removeAttribute('href');
      } else if (/^https?:/i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer nofollow');
      } else {
        node.removeAttribute('target');
        node.removeAttribute('rel');
      }
    }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') ?? '';
      // Same-app paths, demo data URLs, https images, and the Stride API's media files (http only in local development).
      const apiMedia = !!APP.apiBaseUrl && src.startsWith(`${APP.apiBaseUrl}/media/blog/`);
      const allowed = src.startsWith('/') || /^data:image\/(png|jpeg|webp);base64,/i.test(src) || /^https:/i.test(src) || apiMedia;
      if (!allowed) node.removeAttribute('src');
      if (!node.hasAttribute('alt')) node.setAttribute('alt', '');
    }
  });
}

export function sanitizeArticleHtml(html: string): string {
  if (typeof window === 'undefined') return '';
  ensureHooks();
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ADD_DATA_URI_TAGS: ['img'],
  });
}

/** Plain text of article HTML (word counts, empty checks). */
export function htmlToText(html: string): string {
  if (typeof window === 'undefined') return html.replace(/<[^>]*>/g, ' ');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}
