import { expect, test, type Page } from '@playwright/test';

/** README screenshots → docs/screenshots. Run: npm run screenshots */
const dir = 'docs/screenshots';

async function enter(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Administrator demo/ }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

async function settle(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

test.use({ viewport: { width: 1440, height: 900 } });

test('desktop screens', async ({ page }) => {
  await page.goto('/login');
  await settle(page);
  await page.screenshot({ path: `${dir}/01-login.png` });

  await enter(page);
  await settle(page);
  await page.screenshot({ path: `${dir}/02-dashboard.png` });

  await page.goto('/blogs/articles');
  await settle(page);
  await page.screenshot({ path: `${dir}/03-article-list.png` });

  await page.goto('/blogs/articles/art-first-visit');
  await settle(page);
  await page.screenshot({ path: `${dir}/04-editor.png` });

  await page.goto('/blogs/articles/art-ext-sleep');
  await settle(page);
  await page.screenshot({ path: `${dir}/05-editor-external-resource.png` });

  await page.goto('/blogs/articles/art-first-visit/preview');
  await settle(page);
  await page.screenshot({ path: `${dir}/06-preview.png` });

  await page.goto('/media');
  await settle(page);
  await page.screenshot({ path: `${dir}/07-media-library.png` });

  await page.goto('/people');
  await settle(page);
  await page.screenshot({ path: `${dir}/08-people.png` });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('mobile screens', async ({ page }) => {
    await enter(page);
    await settle(page);
    await page.screenshot({ path: `${dir}/09-mobile-dashboard.png` });

    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/10-mobile-navigation.png` });
    await page.keyboard.press('Escape');

    await page.goto('/blogs/articles');
    await settle(page);
    await page.screenshot({ path: `${dir}/11-mobile-article-list.png` });

    await page.goto('/blogs/articles/art-first-visit');
    await settle(page);
    await page.screenshot({ path: `${dir}/12-mobile-editor.png` });

    await page.goto('/login');
    await settle(page);
    await page.screenshot({ path: `${dir}/13-mobile-login.png` });
  });
});
