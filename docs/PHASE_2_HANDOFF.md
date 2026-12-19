# Phase 2 handoff: connecting the Laravel API

Phase 1 is a working interface backed by sample data in the browser. Phase 2 replaces that data source with the
existing Laravel backend at `https://api.stridephysical.com` and adds real authentication. Screens were built against
one interface, so most of the work is a new implementation of that interface.

## 1. The seam: `AdminRepository`

- **Contract:** `src/data/repository.ts`. Every read and write the screens perform.
- **Phase 1 implementation:** `src/data/localRepository.ts`. Browser storage, sample seed, simulated latency.
- **Wiring:** `src/data/WorkspaceProvider.tsx` → `createLocalRepository()`.

Phase 2 steps:

1. Add `src/data/apiRepository.ts` implementing `AdminRepository` over `fetch` to the Laravel API.
2. Swap `createLocalRepository()` for `createApiRepository()` in `WorkspaceProvider.tsx`. Keep the local repository as
   an opt-in demo mode via an environment flag (for example `NEXT_PUBLIC_DEMO_MODE=true`) if a demo remains useful.
3. Map API errors to `DataError` (`src/data/errors.ts`), which the screens already handle:

| HTTP | `DataError.code` | Screens show |
| --- | --- | --- |
| 422 with `errors` | `validation` + `fieldErrors` | Messages next to each field, plus the error summary |
| 404 | `not-found` | "Article not found" etc. |
| 409 | `conflict` | e.g. image in use, last administrator, slug taken |
| 403 | `forbidden` | "Your role cannot make this change." |
| 401 | (new) | Redirect to `/login` |
| 413 | `storage-full` (rename to `too-large`) | Upload error |

The snapshot/subscribe reading model (`getSnapshot`, `subscribe`, `load`) was the simplest fit for one in-browser
store. With an API, swap it for per-collection queries, for example TanStack Query hooks such as `useArticles()` and
`useArticle(id)`, and invalidate them after mutations. `useWorkspaceData()` is the only place screens read data. Replace
it module by module.

## 2. Suggested endpoints

Field names match the TypeScript models in `src/features/*/model.ts`, which are the intended JSON shapes.

| Repository method | Endpoint |
| --- | --- |
| load articles | `GET /api/admin/v1/articles?status=&category=&q=&sort=&page=` (server-side filtering and pagination replace the client-side ones in `ArticlesScreen`) |
| article by id | `GET /api/admin/v1/articles/{id}` |
| `saveArticle(null, …)` | `POST /api/admin/v1/articles` |
| `saveArticle(id, …)` | `PUT /api/admin/v1/articles/{id}` |
| `publishArticle` | `POST /api/admin/v1/articles/{id}/publish` |
| `unpublishArticle` | `POST /api/admin/v1/articles/{id}/unpublish` |
| `archiveArticles` | `POST /api/admin/v1/articles/archive` `{ ids: [] }` |
| `restoreArticle` | `POST /api/admin/v1/articles/{id}/restore` |
| `duplicateArticle` | `POST /api/admin/v1/articles/{id}/duplicate` |
| `deleteArticle` | `DELETE /api/admin/v1/articles/{id}` |
| categories CRUD | `GET/POST /api/admin/v1/categories`, `PUT/DELETE /api/admin/v1/categories/{id}` |
| `addMedia` | `POST /api/admin/v1/media` (multipart upload of the original file) |
| `updateMedia` / `deleteMedia` | `PUT/DELETE /api/admin/v1/media/{id}` |
| people | `GET /api/admin/v1/users`, `POST /api/admin/v1/invitations`, `PUT/DELETE /api/admin/v1/users/{id}` |
| settings | `GET/PUT /api/admin/v1/settings/blog` |
| activity | `GET /api/admin/v1/activity?limit=8` (audit log) |
| — | `GET /api/admin/v1/me` (current user and role) |

The public website will later read published articles from separate public endpoints (for example
`GET /api/v1/blog/articles`). Those public blog pages were deliberately not built in Phase 1.

## 3. Rules the server must own

The client checks these for good UX. The server must enforce them, because client checks can be bypassed:

- **Permissions** (Laravel policies). Administrators can do everything. Editors manage articles, categories and media
  only. Editors must not reach users, invitations or settings. `src/features/auth/permissions.ts` mirrors the matrix for
  the UI.
- Unique, valid slugs (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, ≤ 80), unique among all articles.
- Publish-time required fields, with the same rules as `src/features/blogs/validation.ts`. No future publication
  dates until scheduling is built (see below).
- **External resources:** https only, public host, no credentials in URLs. Store the publisher name, URL, approved
  summary and cover only, never the full text.
- **Only one featured published article.** Publishing a featured article un-features the previous one in the same
  transaction.
- **Rich-text sanitisation on save,** with an allowlist (p, h2, h3, strong, em, u, ul, ol, li, blockquote, a[href], img
  with media id). The client also sanitises with DOMPurify before preview. Links: http(s), mailto and site-relative
  only.
- **Categories:** case-insensitive unique names; "Uncategorized" reserved; deleting sets articles' category to null.
- **Media:** JPG/PNG/WebP checked by content, ≤ 5 MB. Refuse to delete media referenced by a cover or a body image
  (`data-media-id`). Generate resized variants server-side.
- **People:** unique emails; an administrator can't remove or demote themselves; at least one active administrator.

## 4. Authentication

- Replace the simulated `SessionProvider` (`src/features/auth/SessionProvider.tsx`) with one that reads `GET /me`.
  `signInAsDemo` becomes `signIn(email, password)`.
- Recommended: Laravel Sanctum SPA authentication with an HttpOnly session cookie on `.stridephysical.com`, plus CSRF
  (`/sanctum/csrf-cookie`), CORS for `https://admin.stridephysical.com` with credentials, and rate-limited login.
  Never store tokens or passwords in `localStorage`.
- `LoginScreen` already has the email/password form, show/hide and the "Forgot password?" link. Wire them to
  `POST /login` and `POST /forgot-password`, and add a reset-password page for the emailed token.
- Invitations: `POST /invitations` sends a signed, expiring link that lands on an accept-invitation page (to be built).
- Remove the "Administrator demo" and "Client editor demo" buttons, or limit them to a demo build.
- Add security controls (password change, sessions) only once they are backed by the server.

## 5. Media storage

`src/features/media/upload.ts` validates files, then resizes them into a data URL for browser storage. In Phase 2:

1. keep the client checks (type by content, ≤ 5 MB) for fast feedback;
2. upload the original file with multipart `FormData`;
3. let the server store it (S3-compatible storage or the GoDaddy filesystem) and return `MediaItem` with a durable
   `src` URL.

`src/data/bodyMedia.ts` (strip and fill body image sources) then becomes unnecessary. Body images can keep their
`data-media-id` attribute for usage tracking.

## 6. Scheduling (optional, later)

The editor currently refuses future dates and says why. To add scheduling:

- add a `scheduled` status and a `publishAt` timestamp;
- publish due articles with a Laravel scheduled job;
- add a "Schedule" action and a scheduled filter in the list;
- then relax the future-date rule in `validation.ts`.

## 7. Deployment notes (not done in Phase 1)

- Separate repository and Vercel project for `admin.stridephysical.com`. DNS changes are needed.
- Environment: `NEXT_PUBLIC_API_BASE_URL=https://api.stridephysical.com`.
- `next.config.ts` already sends `X-Robots-Tag: noindex`, `X-Frame-Options: DENY` and `nosniff`. Add a Content Security
  Policy once API and media origins are known.
