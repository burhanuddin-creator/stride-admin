/**
 * App-wide constants and the data mode, fixed at build time (NEXT_PUBLIC_* values are inlined by `next build`).
 *
 *  - api (default): every read and write goes to the Stride Laravel API at NEXT_PUBLIC_API_BASE_URL, with a session
 *    cookie and CSRF token. There is no fallback to sample data.
 *  - demo: the Phase 1 browser-only sample workspace. Only when NEXT_PUBLIC_DEMO_MODE=true, which is for local
 *    development and the Playwright tests. next.config.ts refuses to build it on Vercel.
 *  - misconfigured: API mode without a usable API URL. The app shows a configuration error instead of guessing a server.
 */
export type AppMode = 'api' | 'demo' | 'misconfigured';

const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

function resolveMode(): AppMode {
  if (DEMO) return 'demo';
  return /^https?:\/\/[^\s/?#]+$/.test(API_BASE_URL) ? 'api' : 'misconfigured';
}

export const APP = {
  name: 'Stride Admin',
  liveSiteUrl: 'https://stridephysical.com',
  mode: resolveMode(),
  /** Origin of the Laravel API (no trailing slash), e.g. https://api.stridephysical.com. Empty in demo mode. */
  apiBaseUrl: DEMO ? '' : API_BASE_URL,
  phase: DEMO ? 'Phase 1 — UI demonstration' : 'Stride content admin',
} as const;

export const IS_DEMO = APP.mode === 'demo';
