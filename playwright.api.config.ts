import { defineConfig, devices } from '@playwright/test';

/**
 * Real-browser integration tests against a LOCAL, THROWAWAY Stride Laravel API — not demo mode.
 * `npm run test:api` starts both servers:
 *  - e2e-api/server.mjs: the Laravel backend (../stride-platform/backend, or STRIDE_BACKEND_DIR) with a temporary
 *    SQLite database and storage folder, mail off, on http://localhost:8010;
 *  - the admin as a production build (`next build` + `next start`, like the demo suite) on http://localhost:3101 with
 *    NEXT_PUBLIC_API_BASE_URL=http://localhost:8010 (API mode; demo mode off).
 * One worker, tests in order: they share one database, like a real deployment. Never point this at a real server.
 */
const channel = process.env.PW_CHANNEL ?? 'msedge';
const API_PORT = 8010;
const WEB_PORT = 3101;

export default defineConfig({
  testDir: './e2e-api',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-api' }]],
  outputDir: 'test-results-api',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    channel: channel === 'chromium' ? undefined : channel,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    {
      command: 'node e2e-api/server.mjs',
      url: `http://localhost:${API_PORT}/up`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run build && npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/login`,
      reuseExistingServer: false,
      env: { NEXT_PUBLIC_API_BASE_URL: `http://localhost:${API_PORT}`, NEXT_PUBLIC_DEMO_MODE: '' },
      timeout: 400_000,
    },
  ],
});
