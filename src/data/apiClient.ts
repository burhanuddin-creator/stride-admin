import { DataError } from './errors';

/**
 * HTTP client for the Stride admin API (Laravel, /admin-api/v1), used only by the API repository and the session
 * provider.
 *
 *  - The session is an HttpOnly cookie on the API host (`credentials: 'include'`); this code never sees it.
 *  - The CSRF token is kept in memory only (never in storage) and sent as X-CSRF-TOKEN on every change. If it has
 *    expired (419), it is fetched again and the request is retried once.
 *  - Every failure becomes a DataError with a readable message. A 401 also tells the session provider that the session
 *    has ended, so the app can ask the person to sign in again without discarding the page they are on.
 */
export const API_PREFIX = '/admin-api/v1';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface RequestOptions {
  json?: unknown;
  form?: FormData;
  query?: Record<string, string | number | undefined | null>;
  /** Milliseconds before the request is abandoned (default 30 s; uploads use longer). */
  timeoutMs?: number;
  /** A 401 here is an expected answer (e.g. "who am I?" at startup), not an ended session. */
  quietUnauthenticated?: boolean;
}

export const MESSAGES = {
  network: 'Couldn’t reach the Stride server. Check your internet connection, then try again. Nothing was changed.',
  timeout: 'The Stride server took too long to answer. Try again in a moment.',
  unauthenticated: 'Your session has ended. Sign in again to continue — your unsaved work is still on this page.',
  forbidden: 'Your role can’t make this change.',
  origin: 'This admin app isn’t allowed to connect to the Stride server. Check the admin configuration.',
  notFound: 'This item no longer exists. It may have been deleted by someone else.',
  tooLarge: 'The file is too large. Images must be 5 MB or smaller.',
  server: 'The Stride server had a problem, so this change wasn’t saved. Try again in a moment.',
  validation: 'Some details need attention.',
  rateLimited: 'Too many attempts. Please wait a moment and try again.',
} as const;

interface ErrorBody {
  message?: string;
  code?: string;
  errors?: Record<string, string[] | string>;
}

export class ApiClient {
  private csrfToken: string | null = null;
  private csrfRequest: Promise<string> | null = null;
  private readonly sessionEndedListeners = new Set<() => void>();

  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  /** Called whenever the server reports that the session has ended (401, or a CSRF failure that a retry can't fix). */
  onSessionEnded(listener: () => void): () => void {
    this.sessionEndedListeners.add(listener);
    return () => this.sessionEndedListeners.delete(listener);
  }

  /** Login, logout and invitation acceptance return a new token (the session id changes). */
  setCsrfToken(token: string | null | undefined) {
    this.csrfToken = token || null;
  }

  get<T>(path: string, options?: RequestOptions) {
    return this.request<T>('GET', path, options);
  }

  post<T>(path: string, options?: RequestOptions) {
    return this.request<T>('POST', path, options);
  }

  put<T>(path: string, options?: RequestOptions) {
    return this.request<T>('PUT', path, options);
  }

  delete<T>(path: string, options?: RequestOptions) {
    return this.request<T>('DELETE', path, options);
  }

  async request<T>(method: Method, path: string, options: RequestOptions = {}): Promise<T> {
    const first = await this.send(method, path, options);
    if (first.status === 419 && method !== 'GET') {
      // The CSRF token expired (long idle tab). Fetch a fresh one and try once more.
      this.csrfToken = null;
      return this.handle<T>(await this.send(method, path, options), options);
    }
    return this.handle<T>(first, options);
  }

  private async ensureCsrf(): Promise<string> {
    if (this.csrfToken) return this.csrfToken;
    this.csrfRequest ??= (async () => {
      try {
        const response = await this.send('GET', '/csrf', {}, false);
        const body = await this.handle<{ csrfToken: string }>(response, { quietUnauthenticated: true });
        this.csrfToken = body.csrfToken;
        return body.csrfToken;
      } finally {
        this.csrfRequest = null;
      }
    })();
    return this.csrfRequest;
  }

  private async send(method: Method, path: string, options: RequestOptions, withCsrf = method !== 'GET'): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    let body: BodyInit | undefined;
    if (options.form) body = options.form;
    else if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.json);
    }
    if (withCsrf) headers['X-CSRF-TOKEN'] = await this.ensureCsrf();

    const url = new URL(`${this.baseUrl}${API_PREFIX}${path}`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
    try {
      return await this.fetchImpl(url.toString(), {
        method,
        headers,
        body,
        credentials: 'include',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      });
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === 'AbortError';
      throw new DataError('network', timedOut ? MESSAGES.timeout : MESSAGES.network);
    } finally {
      clearTimeout(timer);
    }
  }

  private async handle<T>(response: Response, options: RequestOptions): Promise<T> {
    if (response.status === 204) return undefined as T;
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.ok) return body as T;

    const error = (body && typeof body === 'object' ? body : {}) as ErrorBody;
    const message = typeof error.message === 'string' && error.message ? error.message : '';
    switch (response.status) {
      case 401:
      case 419:
        this.csrfToken = null;
        if (!options.quietUnauthenticated) this.sessionEndedListeners.forEach((listener) => listener());
        throw new DataError('unauthenticated', MESSAGES.unauthenticated);
      case 403:
        throw new DataError('forbidden', error.code === 'origin_not_allowed' ? MESSAGES.origin : MESSAGES.forbidden, undefined, {
          reason: error.code,
        });
      case 404:
        throw new DataError('not-found', MESSAGES.notFound);
      case 409:
        throw new DataError('conflict', message || 'This change conflicts with the current state. Reload and try again.', undefined, {
          reason: error.code,
        });
      case 410:
        throw new DataError('not-found', message || 'This link is invalid or has expired.', undefined, { reason: error.code });
      case 413:
        throw new DataError('too-large', MESSAGES.tooLarge);
      case 422: {
        const fieldErrors: Record<string, string> = {};
        for (const [key, value] of Object.entries(error.errors ?? {})) {
          const first = Array.isArray(value) ? value[0] : value;
          if (typeof first === 'string') fieldErrors[key] = first;
        }
        const firstMessage = Object.values(fieldErrors)[0];
        throw new DataError('validation', firstMessage ?? (message || MESSAGES.validation), fieldErrors);
      }
      case 429: {
        const retryAfter = Number(response.headers.get('Retry-After')) || undefined;
        throw new DataError('rate-limited', message || MESSAGES.rateLimited, undefined, { retryAfter });
      }
      default:
        throw new DataError('server', MESSAGES.server);
    }
  }
}
