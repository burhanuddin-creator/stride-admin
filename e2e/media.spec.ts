import { expect, test } from '@playwright/test';
import { PNG_1PX, enterDemo } from './helpers';

test.beforeEach(async ({ page }) => {
  // Lets a test simulate a full browser storage (QuotaExceededError) on demand.
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if ((window as unknown as { __fullStorage?: boolean }).__fullStorage && key.includes('workspace')) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await enterDemo(page);
  await page.goto('/media');
});

test('upload validation: type, content and size errors', async ({ page }) => {
  await page.getByTestId('media-file-input').setInputFiles([
    { name: 'animation.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') },
    { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('this is not an image at all') },
    { name: 'huge.png', mimeType: 'image/png', buffer: Buffer.concat([PNG_1PX, Buffer.alloc(6 * 1024 * 1024)]) },
  ]);
  const errors = page.getByRole('alert').filter({ hasText: 'Some files weren’t uploaded' });
  await expect(errors).toContainText('“animation.gif” isn’t a supported file type');
  await expect(errors).toContainText('“notes.png” doesn’t appear to be a valid JPG, PNG or WebP image');
  await expect(errors).toContainText('“huge.png” is 6.0 MB. Images must be 5.0 MB or smaller.');
  await expect(page.getByTestId('media-card')).toHaveCount(8);
});

test('upload a valid image, edit its details, and use it as a cover', async ({ page }) => {
  await page.getByTestId('media-file-input').setInputFiles({ name: 'clinic-garden.png', mimeType: 'image/png', buffer: PNG_1PX });
  const details = page.getByRole('dialog', { name: 'Image details' });
  await expect(details).toBeVisible();
  await details.getByLabel('Image description (alt text)').fill('A small test image used in the demo.');
  await details.getByLabel('Credit').fill('Demo upload');
  await details.getByRole('button', { name: 'Save details' }).click();
  await expect(details).toBeHidden();
  await expect(page.getByTestId('media-card')).toHaveCount(9);
  await page.getByLabel('Search images').fill('clinic garden');
  await expect(page.getByTestId('media-card')).toHaveCount(1);

  await page.goto('/blogs/articles/art-travel');
  await page.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a cover image' });
  await picker.getByRole('button', { name: /clinic garden/ }).click();
  await picker.getByRole('button', { name: 'Use as cover image' }).click();
  await expect(page.getByLabel('Image description (alt text)')).toHaveValue('A small test image used in the demo.');
  await expect(page.getByLabel('Image credit')).toHaveValue('Demo upload');
});

test('images used by articles cannot be deleted; unused ones can', async ({ page }) => {
  await page.getByTestId('media-card').filter({ hasText: 'Sunlit treatment room' }).click();
  const details = page.getByRole('dialog', { name: 'Image details' });
  await expect(details.getByRole('link', { name: 'What to expect at your first physical therapy visit' })).toBeVisible();
  await expect(details.getByRole('button', { name: 'Delete image' })).toBeDisabled();
  await details.getByRole('button', { name: 'Cancel' }).click();

  await page.getByTestId('media-file-input').setInputFiles({ name: 'temporary.png', mimeType: 'image/png', buffer: PNG_1PX });
  await page.getByRole('dialog', { name: 'Image details' }).getByRole('button', { name: 'Delete image' }).click();
  await page.getByRole('alertdialog', { name: /Delete “temporary”/ }).getByRole('button', { name: 'Delete image' }).click();
  await expect(page.getByTestId('media-card')).toHaveCount(8);
});

test('a full browser storage is reported and nothing is half-saved', async ({ page }) => {
  await page.evaluate(() => ((window as unknown as { __fullStorage?: boolean }).__fullStorage = true));
  await page.getByTestId('media-file-input').setInputFiles({ name: 'too-much.png', mimeType: 'image/png', buffer: PNG_1PX });
  await expect(page.getByRole('alert').filter({ hasText: 'Browser storage is full' }).first()).toBeVisible();
  await expect(page.getByText(/“too-much.png” wasn’t saved: Browser storage is full/)).toBeVisible();
  await expect(page.getByTestId('media-card')).toHaveCount(8);
});
