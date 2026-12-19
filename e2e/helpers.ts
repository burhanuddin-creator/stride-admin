import { expect, type Page } from '@playwright/test';

export async function enterDemo(page: Page, role: 'administrator' | 'editor' = 'administrator') {
  await page.goto('/login');
  await page.getByRole('button', { name: role === 'administrator' ? /Administrator demo/ : /Client editor demo/ }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

export function row(page: Page, title: string) {
  return page.getByTestId('article-row').filter({ has: page.getByRole('link', { name: title, exact: true }) });
}

export async function rowAction(page: Page, title: string, action: string) {
  await row(page, title).getByRole('button', { name: `More actions for “${title}”` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

/** The page itself never scrolls sideways (tables may scroll inside their own containers). */
export async function expectNoPageOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** A tiny valid PNG (1×1). */
export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
