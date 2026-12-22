# Stride Admin

Content-management admin for **Stride Physical Therapy**, at `admin.stridephysical.com` (production) and
`staging-admin.stridephysical.com` (preview of the `staging` branch) — both using the production API.
It is a separate Next.js app. It reads and saves content through the Stride Laravel API (`/admin-api/v1`, with a
session cookie and CSRF token). It does not modify the public website.

> **Phase 2:** real accounts (administrator and client editor), invitations, password resets, and articles,
> categories, media and settings stored on the server. The Phase 1 browser-only demo remains available for local
> development with `NEXT_PUBLIC_DEMO_MODE=true`. Details: [docs/PHASE_2_HANDOFF.md](docs/PHASE_2_HANDOFF.md).

![Dashboard](docs/screenshots/02-dashboard.png)

## Requirements

- Node.js 22.22 or newer (built and tested with Node 24.22 and npm 11.19)
- For browser tests: Microsoft Edge installed locally (default), Google Chrome, or Playwright's Chromium

## Install and run

```bash
npm ci                 # install exact versions from package-lock.json
npm run dev            # http://localhost:3100
```

Production build:

```bash
npm run build
npm start              # http://localhost:3100
```

### Environment

Copy `.env.example` to `.env.local`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Origin of the Laravel API (no path; the app appends `/admin-api/v1`). `https://api.stridephysical.com` on **both** Vercel Production (`admin.stridephysical.com`) and Preview for the `staging` branch (`staging-admin.stridephysical.com`); `http://localhost:8000` locally. Without it the app shows a configuration error — it never falls back to sample data. |
| `NEXT_PUBLIC_DEMO_MODE` | `true` = the Phase 1 browser-only demo (local development and Playwright only; refused on Vercel). Do not set it in any Vercel environment. |

> **Shared production data.** `staging-admin.stridephysical.com` is a preview of the admin **code** only. It uses the
> production API, so every account, article, category, setting and upload is the live production record, and one browser
> session covers both admin domains. Test there only with clearly marked disposable content. Details:
> [docs/PHASE_2_HANDOFF.md](docs/PHASE_2_HANDOFF.md#environment).

Running against a local API, creating the first administrator, and the cookie rules: see
[docs/PHASE_2_HANDOFF.md](docs/PHASE_2_HANDOFF.md#local-development-against-the-api).

## Entering the demo (demo mode only)

With `NEXT_PUBLIC_DEMO_MODE=true`, open <http://localhost:3100>. You are sent to the sign-in screen. Choose one of:

| Button | Signs in as | Can do |
| --- | --- | --- |
| **Administrator demo** | Demo Administrator (`admin.demo@example.com`) | Everything: articles, categories, media, **People & access**, blog settings, resetting the demo |
| **Client editor demo** | Demo Client Editor (`editor.demo@example.com`) | Articles, categories and media. No team management or blog settings |

The email and password form is there to show the final layout. It never accepts credentials. Submitting it explains that
real authentication arrives in Phase 2. Nothing typed into it is stored.

Demo changes persist in this browser's `localStorage` until you choose **Settings → Reset demo workspace**
(administrator). If the browser blocks storage, the app keeps working in memory and shows a warning. If storage is full,
the change is refused with a clear message and nothing is half-saved.

## Screens

| Screen | Route | Highlights |
| --- | --- | --- |
| Sign in | `/login` | Show/hide password, validation, no public registration, two demo entries |
| Reset password | `/login/reset` | Request screen; states clearly that no email is sent |
| Overview | `/overview` | Counts calculated from the sample data, featured article, recently updated, local activity, publishing checklist |
| All articles | `/blogs/articles` | Cover, title, type (original / external), category, author, status, featured, updated; search, status and category filters, sorting, pagination; duplicate as draft, archive/restore, unpublish, delete with confirmation, bulk archive |
| Create / edit article | `/blogs/articles/new`, `/blogs/articles/[id]` | Original article or external resource; rich-text editor (TipTap); slug, summary, category, tags, author, date, cover with alt text and credit, featured, SEO fields; save draft, preview, publish/update with confirmation; save status, unsaved-change warning, Ctrl+S |
| Article preview | `/blogs/articles/[id]/preview` (also inside the editor) | Desktop/mobile modes, Stride-branded layout, sanitised content, safe publisher link for external resources, clearly marked as a local preview |
| Categories | `/blogs/categories` | Article counts; add/edit/delete; duplicate names prevented; renaming updates articles; deleting keeps articles as Uncategorized |
| Media library | `/media` | Responsive grid, search, JPG/PNG/WebP upload with type, content and size checks, editable name/description/credit, usage list, images in use can't be deleted |
| People & access | `/people` (administrator) | Team list, invitation drafts (no email), edit/remove sample accounts, duplicate emails refused, the signed-in administrator can't remove or demote themselves, last active administrator protected |
| Settings | `/settings` | Blog name, introduction, default author; current account; backend status "Not connected"; reset demo workspace |

### Screenshots

| | |
| --- | --- |
| ![Login](docs/screenshots/01-login.png) | ![Article list](docs/screenshots/03-article-list.png) |
| ![Editor](docs/screenshots/04-editor.png) | ![External resource](docs/screenshots/05-editor-external-resource.png) |
| ![Preview](docs/screenshots/06-preview.png) | ![Media library](docs/screenshots/07-media-library.png) |

Mobile: [dashboard](docs/screenshots/09-mobile-dashboard.png) ·
[navigation](docs/screenshots/10-mobile-navigation.png) ·
[article list](docs/screenshots/11-mobile-article-list.png) ·
[editor](docs/screenshots/12-mobile-editor.png) ·
[sign in](docs/screenshots/13-mobile-login.png).
Regenerate with `npm run screenshots`.

## Demo-mode limitations

These apply only to the browser-only demo (`NEXT_PUBLIC_DEMO_MODE=true`). In API mode, sign-in, roles, email,
uploads and publishing are handled by the Stride server.

- **No backend.** Nothing is read from or sent to `api.stridephysical.com`. Settings shows "Backend connection: Not connected".
- **Simulated sign-in and roles.** There are no accounts, passwords, sessions or tokens. Roles only change what the
  interface shows. They are **not security**. Anyone with browser access could change them. Laravel will enforce
  permissions in Phase 2.
- **No email.** Invitations are saved as drafts and password-reset requests are only acknowledged.
- **Publishing is local.** "Published" means published in this browser's demo workspace. The live website is unchanged,
  and the public blog pages are not built in this phase.
- **No scheduled publishing.** The publication date is a display date. Publishing requires today or an earlier date,
  and the editor explains this.
- **Uploads stay in the browser.** Files up to 5 MB are accepted, then resized (max 1600 px) and saved as data URLs in
  `localStorage`, which is usually limited to about 5 MB per site. Durable uploads arrive in Phase 2.
- **Per-browser data.** Each browser or profile has its own demo workspace. Clearing site data resets it.
- **Back button.** In-app links, sign-out and closing or reloading the tab all warn about unsaved changes. The browser
  Back button inside the app is not intercepted, because Next.js has no route-blocking API.
- **Sample content.** The sample articles are demonstration text, not Stride's approved copy or clinical guidance.
  Sample images are generated illustrations from the approved Stride website package and are labelled as illustrations.
  External-resource samples point to `example.org` / `example.com`.

## Project structure

```
src/
  app/                    Routes only (thin pages)
    login/                Sign in + reset request
    (admin)/              Everything behind the admin shell
  components/
    layout/               AdminShell (sidebar, top bar, mobile drawer), NavigationGuard (unsaved changes)
    ui/                   Design-system components: Button, Field, Dialog, ConfirmDialog, Alert, Badge, Panel,
                          PageHeader/Breadcrumbs, Pagination, ActionMenu, Toast, States
  config/                 App constants and the sidebar registry (navigation.ts)
  data/                   Data-access layer: AdminRepository interface, LocalRepository (browser storage),
                          seed data, storage adapter, errors, React provider
  features/
    auth/                 Simulated session, permissions, login screens
    blogs/                Article and category models, validation, editor, list, preview, categories
    media/                Media model, upload pipeline, library and picker
    people/               Team model and screen
    settings/             Settings model and screen
    overview/             Dashboard
    activity/             Local activity model
  lib/                    Pure helpers: dates, slugs, URL safety, HTML sanitising (DOMPurify)
  styles/                 tokens.css (from the public site) and globals.css
e2e/                      Playwright workflow tests (demo mode)
e2e-api/                  Real-browser integration tests against a throwaway local Laravel API
e2e-screenshots/          Screenshot capture for this README
docs/                     Phase 2 handoff, screenshots
```

**Adding a module later** (for example Services): create `src/features/services/` (model, validation, components), add
route folders under `src/app/(admin)/services/`, add repository methods (and their API implementation), and add one
entry to `src/config/navigation.ts`.

## Design

The tokens are copied from the public site: deep teal `#113b40`, warm ivory and parchment, and restrained clay/copper
accents. Headings use Manrope and body text uses Inter, as on stridephysical.com (checked on the live site). The logo is
the approved Stride lockup from the public site source. The admin has its own layout and does not reuse the public
header or footer.

Accessibility work includes:

- labelled controls, an error summary that links to each field, and `aria-invalid`/`aria-describedby`
- visible keyboard focus and a skip link
- modal dialogs on native `<dialog>`: focus stays inside, Escape closes them, and focus returns to the opener
- a keyboard-operable row action menu
- focus moves to the page heading after navigation
- reduced-motion support
- muted text at ≥ 6:1 contrast
- tables that scroll inside their own region, so the page never scrolls sideways

## Quality checks

```bash
npm run typecheck      # next typegen + tsc
npm run lint           # ESLint (next/core-web-vitals + typescript)
npm test               # Vitest unit tests (validation, slugs, URL safety)
npm run build          # production build
npm run test:e2e       # Playwright: builds, starts on :4300, runs desktop (1440px) and mobile (390px) projects
npm run check          # typecheck + lint + unit tests + build
npm run test:api       # Playwright against a THROWAWAY LOCAL Laravel API (needs PHP and ../stride-platform/backend)
```

Unit tests also cover the API client (CSRF, error mapping, session expiry) and the API repository (loading, version
conflicts, multipart uploads). Browser tests build the app in demo mode and use the locally installed Microsoft Edge (`PW_CHANNEL=chrome` for Chrome, or `PW_CHANNEL=chromium` after
`npx playwright install chromium`). They cover:

- simulated sign-in, password reset and both roles' navigation
- drafts: create, save, reopen
- publish, preview and unpublish
- duplicate, archive, restore and delete
- bulk archive, search, filters and pagination
- the featured-article rule
- rich text and HTML sanitising
- the unsaved-changes warning
- external-link validation
- upload errors and a full-storage error
- image selection and in-use protection
- category rename and delete
- people rules and settings reset
- mobile navigation, horizontal-overflow checks at 390, 820 and 1440 px, keyboard dialog behaviour, and form labels

## Phase 2

See [docs/PHASE_2_HANDOFF.md](docs/PHASE_2_HANDOFF.md): modes, API client, session handling, differences from the
original proposals, environment per Vercel project, and what remains.
