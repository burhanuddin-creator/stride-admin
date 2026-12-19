import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Captures the README screenshots into docs/screenshots (npm run screenshots). */
export default defineConfig({
  ...base,
  testDir: './e2e-screenshots',
  fullyParallel: false,
  workers: 1,
  projects: [{ name: 'screenshots', use: { ...base.use } }],
});
