import { expect, test } from '@playwright/test';
import { enterDemo, row } from './helpers';

test('external resource: URL validation, publish and safe publisher link', async ({ page }) => {
  await enterDemo(page);
  await page.goto('/blogs/articles/new');
  await page.getByLabel('External resource').check();
  await expect(page.getByRole('heading', { name: 'External resource' })).toBeVisible();
  await expect(page.locator('#article-body')).toHaveCount(0);

  await page.getByLabel('Title', { exact: true }).fill('Stretching basics from a sample publisher');
  await page.getByLabel('Original publisher name').fill('Example Health Library (sample publisher)');
  const url = page.getByLabel('Full source URL');

  for (const [value, message] of [
    ['javascript:alert(1)', 'Only web addresses (https://) are allowed.'],
    ['example.org/article', 'Enter a full URL, starting with https://'],
    ['http://www.example.org/article', 'Use a secure https:// address.'],
    ['https://localhost/article', 'Enter a public website address.'],
    ['https://user:pass@example.org/a', 'URLs must not contain a username or password.'],
  ]) {
    await url.fill(value);
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.locator('#article-url-error')).toHaveText(message);
  }

  await url.fill('https://www.example.org/stretching-basics');
  await page.getByLabel('Approved short summary').fill('A sample publisher’s plain-language overview of gentle stretching routines.');
  await page.getByLabel('Category').selectOption({ label: 'Recommended reading' });
  await page.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a cover image' });
  await picker.getByRole('button', { name: /Back care session/ }).click();
  await picker.getByRole('button', { name: 'Use as cover image' }).click();

  await page.getByRole('button', { name: 'Publish…' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Publish this article?' });
  await expect(confirm).toContainText('links to example.org');
  await confirm.getByRole('button', { name: 'Publish article' }).click();
  await expect(page).toHaveURL(/\/blogs\/articles\/art-/);

  await page.getByRole('link', { name: 'Open saved preview' }).click();
  const preview = page.getByTestId('article-preview');
  await expect(preview).toContainText('External resource');
  const link = preview.getByRole('link', { name: /Read on Example Health Library/ });
  await expect(link).toHaveAttribute('href', 'https://www.example.org/stretching-basics');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);

  await page.goto('/blogs/articles');
  await expect(row(page, 'Stretching basics from a sample publisher')).toContainText('External resource');
});
