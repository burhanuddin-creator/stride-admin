<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Stride Admin — project rules

- Separate app from the public site (`../stridephysical`) and the Laravel API (`api.stridephysical.com`). Never modify either from here.
- Phase 1 is a UI demonstration: no API calls, real authentication, emails or deployment. Data goes through `AdminRepository`
  (`src/data/repository.ts`); screens never touch `localStorage` directly (only `src/data/*` and the session provider do).
- Feature code lives in `src/features/<module>/` (model, validation, components). Shared UI is in `src/components/ui/`.
  New admin modules add a nav entry in `src/config/navigation.ts` and a route folder in `src/app/(admin)/`.
- Use the semantic tokens in `src/styles/tokens.css` (copied from the public site), CSS Modules per component, lucide icons.
- Roles are interface-only. Never describe them as security; Laravel enforces permissions in Phase 2.
- Sample images are generated illustrations from the approved website package — keep them labelled as illustrations.
  No real patient information, passwords or personal emails in sample data (use example.com).
- Checks: `npm run check` (typecheck, lint, unit tests, build) and `npm run test:e2e` (Playwright on local Edge).
