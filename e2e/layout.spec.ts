import { expect, test } from '@playwright/test';
import { enterDemo, expectNoPageOverflow, rowAction } from './helpers';

const PAGES = ['/overview', '/blogs/articles', '/blogs/articles/art-first-visit', '/blogs/articles/art-first-visit/preview', '/blogs/categories', '/media', '/people', '/settings'];

test('@mobile navigation drawer opens, closes with Escape and restores focus', async ({ page }) => {
  await enterDemo(page);
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  await expect(page.getByRole('navigation', { name: 'Main', exact: true })).toBeHidden();
  await menuButton.click();
  const drawer = page.getByRole('dialog', { name: 'Navigation menu' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText('Demo Administrator')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await drawer.getByRole('link', { name: 'Categories' }).click();
  await expect(page).toHaveURL(/\/blogs\/categories$/);
  await expect(drawer).toBeHidden();

  await menuButton.click();
  await drawer.getByRole('button', { name: 'Close navigation menu' }).click();
  await expect(drawer).toBeHidden();
});

test('@mobile pages have no whole-page horizontal scrolling at 390px', async ({ page }) => {
  // Many full page loads in one test: allow more than the 30 s default when workers run in parallel.
  test.setTimeout(120_000);
  await enterDemo(page);
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoPageOverflow(page);
  }
  await page.goto('/login');
  await expectNoPageOverflow(page);
});

test('no whole-page horizontal scrolling on desktop and tablet', async ({ page }) => {
  // Many full page loads in one test: allow more than the 30 s default when workers run in parallel.
  test.setTimeout(120_000);
  await enterDemo(page);
  for (const width of [1440, 820]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoPageOverflow(page);
    }
  }
});

test('keyboard: row menu and confirmation dialog trap focus, close with Escape and restore focus', async ({ page }) => {
  await enterDemo(page);
  await page.goto('/blogs/articles');
  const trigger = page.getByRole('button', { name: 'More actions for “Choosing footwear for long days on your feet”' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await rowAction(page, 'Choosing footwear for long days on your feet', 'Delete…');
  const dialog = page.getByRole('alertdialog', { name: 'Delete this article?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  // Tab cycles within the modal dialog.
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    const inside = await dialog.evaluate((el) => el.contains(document.activeElement) || document.activeElement === document.body);
    expect(inside).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('every form control has an accessible label', async ({ page }) => {
  // Many full page loads in one test: allow more than the 30 s default when workers run in parallel.
  test.setTimeout(120_000);
  await enterDemo(page);
  for (const path of ['/blogs/articles', '/blogs/articles/art-ext-sleep', '/blogs/articles/new', '/media', '/settings']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const unlabeled = await page.evaluate(() =>
      [...document.querySelectorAll('input:not([type=hidden]):not([aria-hidden=true]), select, textarea')]
        .filter((el) => {
          const e = el as HTMLInputElement;
          return !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby');
        })
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(unlabeled, path).toEqual([]);
  }
});

test('opening the editor does not steal focus or scroll the page', async ({ page }) => {
  await enterDemo(page);
  await page.goto('/blogs/articles/art-first-visit');
  await expect(page.locator('#article-body')).toBeVisible();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('#article-body')).not.toBeFocused();
});
