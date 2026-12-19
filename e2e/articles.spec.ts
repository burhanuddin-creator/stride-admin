import { expect, test } from '@playwright/test';
import { enterDemo, row, rowAction } from './helpers';

test.beforeEach(async ({ page }) => {
  await enterDemo(page);
});

test('dashboard counts come from the sample collection', async ({ page }) => {
  await expect(page.getByTestId('stat-Total articles')).toHaveText('13');
  await expect(page.getByTestId('stat-Published')).toHaveText('7');
  await expect(page.getByTestId('stat-Drafts')).toHaveText('4');
  await expect(page.getByTestId('stat-Categories')).toHaveText('5');
  await expect(page.getByRole('heading', { name: 'What to expect at your first physical therapy visit' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Publishing checklist' })).toBeVisible();
});

test('create, save and reopen a draft (incomplete drafts allowed)', async ({ page }) => {
  await page.getByRole('link', { name: 'Create article' }).click();
  await expect(page).toHaveURL(/\/blogs\/articles\/new$/);
  await expect(page.getByTestId('save-state')).toHaveText(/Not saved yet/);

  // A draft needs at least a title.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Fix 1 item before saving')).toBeVisible();

  await page.getByLabel('Title', { exact: true }).fill('Hydration habits for busy weeks');
  await expect(page.getByLabel('URL slug')).toHaveValue('hydration-habits-for-busy-weeks');
  await expect(page.getByTestId('save-state')).toHaveText(/Unsaved changes/);

  const editor = page.locator('#article-body');
  await editor.click();
  await page.keyboard.type('Keep a water bottle where you can see it.');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type(' Small habits add up.');

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/blogs\/articles\/art-/);
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);

  await page.reload();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Hydration habits for busy weeks');
  await expect(page.locator('#article-body strong')).toHaveText('Small habits add up.');
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);

  await page.goto('/blogs/articles');
  await expect(row(page, 'Hydration habits for busy weeks')).toContainText('Draft');
});

test('publish with validation, preview desktop/mobile, then unpublish', async ({ page }) => {
  await page.goto('/blogs/articles');
  await row(page, 'Comfortable gardening this spring').getByRole('link', { name: /^Edit/ }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);

  await page.getByRole('button', { name: 'Publish…' }).click();
  const summary = page.getByText(/Fix \d+ items before publishing/);
  await expect(summary).toBeVisible();
  await expect(page.getByRole('link', { name: /Summary: Enter a short summary/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Cover image: Choose a cover image/ })).toBeVisible();

  await page.getByLabel('Short summary').fill('Ideas for keeping garden jobs comfortable: kneeling pads, tool handles and breaks.');
  await page.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a cover image' });
  await picker.getByRole('button', { name: /Walking with support/ }).click();
  await picker.getByRole('button', { name: 'Use as cover image' }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByLabel('Image description (alt text)')).toHaveValue(/older man walks carefully/);

  // A future publication date is refused (no scheduled publishing).
  await page.getByLabel('Publication date').fill('2099-01-01');
  await page.getByRole('button', { name: 'Publish…' }).click();
  await expect(page.getByRole('link', { name: /Scheduled publishing isn’t available/ })).toBeVisible();
  await page.getByLabel('Publication date').fill('2026-12-01');

  await page.getByRole('button', { name: 'Publish…' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Publish this article?' });
  await expect(confirm).toContainText('The live website is not changed');
  await confirm.getByRole('button', { name: 'Publish article' }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByText('Published', { exact: true }).first()).toBeVisible();

  // Preview the saved article.
  await page.getByRole('link', { name: 'Open saved preview' }).click();
  const preview = page.getByTestId('article-preview');
  await expect(preview).toContainText('Local preview — not published on stridephysical.com');
  await expect(preview.getByRole('heading', { name: 'Comfortable gardening this spring' })).toBeVisible();
  await expect(preview).toContainText('Ideas for keeping garden jobs comfortable');
  await page.getByRole('button', { name: 'Mobile' }).click();
  await expect(page.getByRole('button', { name: 'Mobile' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await preview.boundingBox())?.width ?? 0).toBeLessThanOrEqual(392);

  // Unpublish from the list.
  await page.goto('/blogs/articles');
  await rowAction(page, 'Comfortable gardening this spring', 'Unpublish');
  await page.getByRole('alertdialog', { name: 'Unpublish this article?' }).getByRole('button', { name: 'Unpublish' }).click();
  await expect(row(page, 'Comfortable gardening this spring')).toContainText('Draft');
});

test('duplicate, archive, restore and delete with confirmation', async ({ page }) => {
  await page.goto('/blogs/articles');
  const title = 'Taking the stairs with more confidence';
  await page.getByLabel('Search').fill('stairs');

  await rowAction(page, title, 'Duplicate as draft');
  await expect(row(page, `Copy of ${title}`)).toContainText('Draft');
  await expect(row(page, `Copy of ${title}`)).toContainText('/stairs-with-confidence-copy');
  // Duplicating clears the filters so the new copy is visible at the top; search again.
  await page.getByLabel('Search').fill('stairs');

  await rowAction(page, title, 'Archive');
  await expect(row(page, title)).toContainText('Archived');
  await rowAction(page, title, 'Restore to drafts');
  await expect(row(page, title)).toContainText('Draft');

  await rowAction(page, `Copy of ${title}`, 'Delete…');
  const dialog = page.getByRole('alertdialog', { name: 'Delete this article?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(row(page, `Copy of ${title}`)).toHaveCount(1);
  await rowAction(page, `Copy of ${title}`, 'Delete…');
  await page.getByRole('alertdialog', { name: 'Delete this article?' }).getByRole('button', { name: 'Delete article' }).click();
  await expect(row(page, `Copy of ${title}`)).toHaveCount(0);
});

test('bulk archive, search, filters, sorting and pagination', async ({ page }) => {
  await page.goto('/blogs/articles');
  await expect(page.getByTestId('result-count')).toHaveText('13 articles');
  await expect(page.getByTestId('article-row')).toHaveCount(8);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByTestId('article-row')).toHaveCount(5);
  await expect(page.getByText('Showing 9–13 of 13 articles')).toBeVisible();

  await page.getByLabel('Status').selectOption('published');
  await expect(page.getByTestId('result-count')).toHaveText('7 of 13 articles match');
  await page.getByLabel('Category').selectOption({ label: 'Active living' });
  await expect(page.getByTestId('article-row')).toHaveCount(2);
  await page.getByLabel('Sort by').selectOption({ label: 'Title (A–Z)' });
  await expect(page.getByTestId('article-row').first()).toContainText('Building a walking routine');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Search').fill('stairs');
  await expect(page.getByTestId('article-row')).toHaveCount(1);
  await page.getByLabel('Search').fill('zzzz-no-match');
  await expect(page.getByText('No articles match these filters')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await page.getByLabel('Status').selectOption('published');

  await row(page, 'Taking the stairs with more confidence').getByRole('checkbox').check();
  await row(page, 'Strength training basics for everyday life').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Archive selected' }).click();
  await page.getByRole('alertdialog', { name: 'Archive 2 articles?' }).getByRole('button', { name: 'Archive selected' }).click();
  await expect(page.getByText('Archived 2 articles.').first()).toBeAttached();
  await page.getByLabel('Status').selectOption('archived');
  await expect(row(page, 'Taking the stairs with more confidence')).toContainText('Archived');
  await expect(row(page, 'Strength training basics for everyday life')).toContainText('Archived');
});

test('only one published article can be featured', async ({ page }) => {
  await page.goto('/blogs/articles');
  await row(page, 'Building a walking routine you’ll keep').getByRole('link', { name: /^Edit/ }).click();
  await page.getByLabel('Feature this article').check();
  await expect(page.getByText(/Publishing will replace “What to expect at your first physical therapy visit”/)).toBeVisible();
  await page.getByRole('button', { name: 'Update published article' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Update article' }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);
  await page.goto('/overview');
  await expect(page.getByRole('heading', { level: 3, name: 'Building a walking routine you’ll keep' })).toBeVisible();
  await page.goto('/blogs/articles?status=published');
  await expect(page.getByText('Featured', { exact: true })).toHaveCount(1);
});

test('rich text: headings, lists, quote, safe links, undo/redo, library image, sanitised preview', async ({ page }) => {
  await page.goto('/blogs/articles/new');
  await page.getByLabel('Title', { exact: true }).fill('Editor feature check');
  const editor = page.locator('#article-body');
  await editor.click();
  await page.getByRole('button', { name: 'Heading 2' }).click();
  await page.keyboard.type('Section heading');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bulleted list' }).click();
  await page.keyboard.type('First point');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Quote' }).click();
  await page.keyboard.type('A quoted line');
  await expect(editor.locator('h2')).toHaveText('Section heading');
  await expect(editor.locator('ul li')).toHaveText('First point');
  await expect(editor.locator('blockquote')).toHaveText('A quoted line');

  // Undo / redo.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(editor).not.toContainText('A quoted line');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(editor.locator('blockquote')).toHaveText('A quoted line');

  // Unsafe link rejected, safe link applied.
  await page.keyboard.press('Shift+Home');
  await page.getByRole('button', { name: 'Add link' }).click();
  const linkDialog = page.getByRole('dialog', { name: 'Add link' });
  await linkDialog.getByLabel('Web address').fill('javascript:alert(1)');
  await linkDialog.getByRole('button', { name: 'Apply link' }).click();
  await expect(linkDialog.getByText(/Script and data links are not allowed/)).toBeVisible();
  await linkDialog.getByLabel('Web address').fill('https://www.example.org/resource');
  await linkDialog.getByRole('button', { name: 'Apply link' }).click();
  await expect(editor.locator('a[href="https://www.example.org/resource"]')).toHaveText('A quoted line');

  // Image from the media library (needs a description).
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Insert image from media library' }).click();
  const picker = page.getByRole('dialog', { name: 'Insert an image' });
  await picker.getByRole('button', { name: /Strength guidance/ }).click();
  await picker.getByLabel('Image description (alt text)').fill('');
  await picker.getByRole('button', { name: 'Insert image' }).click();
  await expect(picker.getByText(/Describe what the image shows/)).toBeVisible();
  await picker.getByLabel('Image description (alt text)').fill('A coach guides two women lifting dumbbells.');
  await picker.getByRole('button', { name: 'Insert image' }).click();
  await expect(editor.locator('img[data-media-id="media-strength"]')).toHaveAttribute('alt', 'A coach guides two women lifting dumbbells.');

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);

  // Unsafe HTML smuggled into storage is stripped before preview.
  const id = page.url().split('/').pop()!;
  await page.evaluate((articleId) => {
    const key = 'stride-admin-demo:workspace:v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const a = data.articles.find((x: { id: string }) => x.id === articleId);
    a.bodyHtml += '<p id="xss">Hi<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:alert(1)">bad</a></p>';
    localStorage.setItem(key, JSON.stringify(data));
  }, id);
  await page.goto(`/blogs/articles/${id}/preview`);
  const preview = page.getByTestId('article-preview');
  await expect(preview.locator('h2', { hasText: 'Section heading' })).toBeVisible();
  await expect(preview.locator('a[href="https://www.example.org/resource"]')).toHaveAttribute('rel', /noopener/);
  await expect(preview.locator('script')).toHaveCount(0);
  await expect(preview.locator('[onerror]')).toHaveCount(0);
  await expect(preview.locator('a[href^="javascript"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
});

test('warns before leaving with unsaved changes', async ({ page }) => {
  await page.goto('/blogs/articles/art-footwear');
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);
  await page.getByLabel('Title', { exact: true }).fill('Choosing footwear — edited');
  await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Media library' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL(/art-footwear$/);
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Choosing footwear — edited');

  await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Media library' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Leave and discard changes' }).click();
  await expect(page).toHaveURL(/\/media$/);
});
