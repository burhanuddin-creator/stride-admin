# Phase 2: the admin connected to the Laravel API

Phase 2 connects this admin to the Stride Laravel backend: real accounts, roles enforced by the server, and articles,
categories, media, team and settings stored in the database. The Phase 1 screens and workflows are unchanged. Only
their data source and the wording that described the demo have changed.

Backend details are in the `stride-platform` repository, at `backend/docs/ADMIN_API.md`. That document covers
endpoints, response shapes, security, environment, first-administrator setup and the production release checklist
(advisories, backups, migration review, deploy order, rollback).

## Modes

The mode is fixed at build time (`src/config/app.ts`):

| Mode | When | Data |
| --- | --- | --- |
| `api` | `NEXT_PUBLIC_API_BASE_URL` is set (normal) | The Stride API only. Nothing is kept in browser storage, and there is no fallback to sample data. |
| `demo` | `NEXT_PUBLIC_DEMO_MODE=true` | The Phase 1 browser workspace (`localRepository.ts`). For local development and the Playwright suite only. `next.config.ts` fails the build on Vercel. |
| `misconfigured` | Neither is set | Every screen shows "Stride Admin can't connect to the server" with the reason. No requests are sent. |

## What was built

| Area | Files |
| --- | --- |
| HTTP client | `src/data/apiClient.ts` |
| API repository | `src/data/apiRepository.ts` (implements `AdminRepository`) |
| Wiring | `src/data/WorkspaceProvider.tsx` (`useBackend()` exposes the client to the session provider) |
| Session | `src/features/auth/SessionProvider.tsx` (API and demo implementations behind one context) |
| Session expiry | `src/features/auth/components/SessionExpiredDialog.tsx`, rendered by `AdminShell` |
| New screens | `/login/reset/new` (`ResetPasswordScreen`) and `/accept-invitation` (`AcceptInvitationScreen`) |
| Wired screens | Login, forgot password, People (real invitations, resend, statuses invited / active / inactive), Settings (account and connection; no demo reset), media upload (original file), editor (article version) |
| Tests | `src/data/apiClient.test.ts`, `src/data/apiRepository.test.ts` (unit); `e2e/` (Playwright, demo mode); `e2e-api/` (Playwright against a throwaway local Laravel API, `npm run test:api`). |

### HTTP client

`src/data/apiClient.ts` handles every request:

- `credentials: 'include'`, so the HttpOnly session cookie on the API host is sent.
- The CSRF token is kept in memory only, from `GET /csrf`, and sent as `X-CSRF-TOKEN`. After a `419`, it fetches a
  new token and retries once.
- It maps every failure to a `DataError`:

| HTTP | `code` | Notes |
| --- | --- | --- |
| 401, or 419 after the retry | `unauthenticated` | Also tells the session provider, which opens the sign-in dialog |
| 403 | `forbidden` | `origin_not_allowed` is the configuration message |
| 404 or 410 | `not-found` | |
| 409 | `conflict` | `reason` holds the server code, for example `version_conflict` or `media_in_use` |
| 413 | `too-large` | |
| 422 | `validation` | `fieldErrors` uses the editor's field keys |
| 429 | `rate-limited` | `retryAfter` holds the wait in seconds |
| 5xx | `server` | Server details are never shown |
| Offline or timeout | `network` | |

### API repository

`src/data/apiRepository.ts`:

- **Loading.** Nothing loads until someone signs in. Then it loads every collection, reading all article pages at
  100 per page. Editors do not request `/users`.
- **Saving.** A change updates the workspace from the server's answer, then everything is re-read in the background so
  counts, activity and media usage stay right.
- **Errors.** A failed first load shows an error page with "Try again".
- **Version conflicts.**
  - Saves send the version the editor loaded (`SaveOptions.version`, tracked in `ArticleEditor`).
  - If someone else saved in between, the server answers 409 and the editor shows the message. The text stays in the
    editor.
- **Uploads.** `prepareApiUpload` runs the same checks as Phase 1 (type by content, at most 5 MB, readable, between 50
  and 6000 px). It then sends the original file as multipart data. It never resizes or stores a data URL.

### Session

- At startup the provider calls `GET /me`. A 401 means signed out. Any other failure shows the "can't connect" page
  with "Try again".
- **Expired session.**
  - If any request returns 401 while someone is signed in, `expired` becomes true and the shell shows a sign-in dialog
    over the current page.
  - The page stays mounted, so unsaved editor text is kept: sign in, then save again.
  - Signing in again as the same person keeps the loaded workspace.
- **Sign-out.** Calls `POST /logout`, clears the workspace and goes to `/login`.

### Preventing duplicate submissions

- Buttons show a busy state while their request runs (`busy`).
- Form handlers ignore a second submit while the first is running.
- Uploads run one at a time.

## Differences from the Phase 1 proposals

These are deliberate. The handoff's suggestions were checked against the real code and infrastructure.

- **Path.** The admin API is at `/admin-api/v1`, not `/api/admin/v1`. This keeps it out of the public `api/*` CORS
  configuration, which has no credentials and stays unchanged.
- **Cookie.** The session cookie is host-only on the API host (`api.stridephysical.com`). It is not set on
  `.stridephysical.com`, because a domain-wide cookie would also reach the public site.
  - `admin.` and `staging-admin.stridephysical.com` are both the same site as `api.stridephysical.com`, so
    `SameSite=Lax` cookies are sent with credentialed requests from either.
  - The CSRF token comes from `GET /admin-api/v1/csrf` (JSON), not from `/sanctum/csrf-cookie`.
- **Reading model.** The snapshot/subscribe model was kept instead of TanStack Query, so no screen had to change.
  Lists are filtered on the client after a full load. This is fine for a clinic blog's size. The server endpoints
  already support filtering and paging if that is needed later.
- **Image variants.** Not generated: the hosting PHP has no GD guaranteed. Images are stored as uploaded. Ask editors to
  export them at web size.
- **`bodyMedia.ts`.** Still used by demo mode. In API mode the server rewrites body-image `src` attributes from
  `data-media-id`.

## Environment

Decision: **both admin frontends use the same production API**, `https://api.stridephysical.com`. There is no staging
API for the admin, and `api-staging.stridephysical.com` is not used.

| Vercel environment | Domain | Git branch | `NEXT_PUBLIC_API_BASE_URL` | `NEXT_PUBLIC_DEMO_MODE` |
| --- | --- | --- | --- | --- |
| Production | `admin.stridephysical.com` | `main` | `https://api.stridephysical.com` | not set |
| Preview | `staging-admin.stridephysical.com` (assigned to the branch) | `staging` | `https://api.stridephysical.com` | not set |

- Set the Preview value scoped to the `staging` branch (Vercel → Settings → Environment Variables → Preview → branch
  `staging`). Remove `NEXT_PUBLIC_DEMO_MODE` from every Vercel environment (a Vercel build with it set to `true`
  fails on purpose). Redeploy after changing `NEXT_PUBLIC_*` values: they are compiled into the build.
- The value is the origin only. `src/config/app.ts` accepts `https?://host[:port]` (a trailing slash is stripped) and
  `ApiClient` appends `/admin-api/v1`. Anything else shows the "not configured" screen.
- The API allows exactly `https://admin.stridephysical.com` and `https://staging-admin.stridephysical.com`
  (`ADMIN_ALLOWED_ORIGINS`). Other preview deployments and `*.vercel.app` URLs get `403 origin_not_allowed` and cannot
  sign in.

### What sharing the production API means

- **Same data.** `staging-admin` is a preview of the admin **code**, not of the data. Accounts, articles, categories,
  settings, activity and uploaded images are the production records. Publishing from `staging-admin` publishes on the
  live public blog API. A different branch does not isolate records, uploads or accounts.
- **Same session.** The session cookie belongs to `api.stridephysical.com`, so one browser has one admin session for
  both domains: signing in or out on one does so on the other. The API does not pick a separate "staging" cookie for
  requests from `staging-admin`.
- **Same rules.** Roles, CSRF, throttling and account checks are enforced by the server for both domains alike.
- **Links.** Invitation and reset links point to `https://admin.stridephysical.com` (`ADMIN_FRONTEND_URL`). Admin email
  is off for now; links are printed on the server with `php artisan stride:admin:create-first` /
  `stride:admin:invite-link`.
- **Testing on staging-admin** is testing on production: use clearly marked disposable content (e.g. titles starting
  `ZZ TEST – delete me`), delete it afterwards, and never change existing clinic content. The automated suites never
  run against production.

### Order of release

The backend must be live first. Follow *Production backend release checklist* in `backend/docs/ADMIN_API.md`
(production deploys only from `main`): advisories, backups, migration review, server `.env`, deploy, first
administrator — then set the Vercel variables above, redeploy both admin environments, and verify sign-in on both
domains.

## Local development against the API

1. In the backend, run `php artisan migrate`. Then set these in a local env (they are not in the committed `.env`):
   - `ADMIN_ALLOWED_ORIGINS=http://localhost:3100`
   - `ADMIN_FRONTEND_URL=http://localhost:3100`
2. In the backend, run `php artisan serve --host=localhost`, then
   `php artisan stride:admin:create-first --name=… --email=…` and open the printed link.
3. In this repo, put `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` in `.env.local`, then run `npm run dev`.
4. Use `localhost` for both apps, not `127.0.0.1`. Otherwise the browser treats them as different sites and drops the
   cookie.

## Integration tests against a local API

`npm run test:api` (config `playwright.api.config.ts`) runs a real browser against the real Laravel code — not demo
mode — without touching any real environment:

- `e2e-api/server.mjs` starts the backend from `../stride-platform/backend` (or `STRIDE_BACKEND_DIR`) with PHP's built-in
  server behind a small loopback-only proxy on `http://localhost:8010`. Database (SQLite), storage (sessions, cache,
  logs, uploads) and the config/route caches live in a temporary folder (`%TEMP%/stride-admin-api-e2e`, recreated each
  run). Mail is off, a random `APP_KEY` is generated, and the backend's own `.env`, `storage/` and `bootstrap/cache`
  are not written.
- The admin is built and started on `http://localhost:3101` with `NEXT_PUBLIC_API_BASE_URL=http://localhost:8010`.
- `e2e-api/admin-api.spec.ts` runs in order on one database: first administrator via `stride:admin:create-first`;
  CSRF initialisation and sign-in; session restore after reload; editor invited from Team (link via
  `stride:admin:invite-link`) with team/settings refused by the server; upload, SVG refusal, save, publish, public read,
  referenced-image protection, unpublish; expired-session recovery keeping unsaved text; logout invalidating the
  session (a replayed old cookie is refused).
- Not covered locally: HTTPS-only (`Secure`) cookies, Cloudflare in front of the API, and the real custom domains —
  see "What was verified locally, and what was not" in `backend/docs/ADMIN_API.md`.

## Still to do

- A Content-Security-Policy in `next.config.ts` (`connect-src` and `img-src` for `https://api.stridephysical.com`).
- Scheduled publishing. See the backend document; the editor still refuses future dates.
- Public blog pages on the website (Phase 3), using `GET /api/v1/blog/*`.
