/**
 * URL safety rules shared by external resources, editor links and the preview.
 * Only absolute https:// (and http://) URLs to a public-looking host are accepted; javascript:, data:, credentials
 * in URLs and local hosts are rejected.
 */

export type UrlCheck = { ok: true; url: URL } | { ok: false; message: string };

const LOCAL_HOSTS = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|169\.254\.)/i;

export function checkPublicUrl(raw: string, { requireHttps = true } = {}): UrlCheck {
  const value = raw.trim();
  if (!value) return { ok: false, message: 'Enter a URL.' };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, message: 'Enter a full URL, starting with https://' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, message: 'Only web addresses (https://) are allowed.' };
  }
  if (requireHttps && url.protocol !== 'https:') {
    return { ok: false, message: 'Use a secure https:// address.' };
  }
  if (url.username || url.password) return { ok: false, message: 'URLs must not contain a username or password.' };
  if (!url.hostname.includes('.') || LOCAL_HOSTS.test(url.hostname)) {
    return { ok: false, message: 'Enter a public website address.' };
  }
  return { ok: true, url };
}

/** Links inside article content: public http(s), mailto:, or a site-relative path. */
export function isSafeContentHref(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value)) return true;
  return checkPublicUrl(value, { requireHttps: false }).ok;
}

export function hostnameOf(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
}
