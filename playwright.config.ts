import { defineConfig, devices } from '@playwright/test';

/**
 * Browser workflow tests against a production build (`next build` + `next start`).
 * Uses the locally installed Microsoft Edge by default (no browser download). Set PW_CHANNEL=chrome for Google Chrome,
 * or PW_CHANNEL=chromium after `npx playwright install chromium`.
 * Every test gets a fresh browser context, so each starts from the sample workspace.
 */
const channel = process.env.PW_CHANNEL ?? 'msedge';
const port = 4300;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  workers: 3,
  // Long end-to-end workflows run in parallel against one production server.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    channel: channel === 'chromium' ? undefined : channel,
  },
  projects: [
    { name: 'desktop', grepInvert: /@mobile/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', grep: /@mobile/, use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false,
    // The workflow tests run against the browser-only demo workspace; they never call a real API.
    env: { NEXT_PUBLIC_DEMO_MODE: 'true', NEXT_PUBLIC_API_BASE_URL: '' },
    timeout: 400_000,
  },
});
