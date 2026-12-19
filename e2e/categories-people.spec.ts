import { expect, test } from '@playwright/test';
import { enterDemo, row } from './helpers';

test.beforeEach(async ({ page }) => {
  await enterDemo(page);
});

test('categories: add, prevent duplicates, rename updates articles, delete keeps articles', async ({ page }) => {
  await page.goto('/blogs/categories');
  const catRow = (name: string) => page.getByTestId('category-row').filter({ hasText: name });
  await expect(catRow('Active living').getByTestId('category-count')).toHaveText('3');

  await page.getByRole('button', { name: 'Add category' }).click();
  let dialog = page.getByRole('dialog', { name: 'Add category' });
  await dialog.getByLabel('Name').fill('  everyday MOVEMENT ');
  await dialog.getByRole('button', { name: 'Add category' }).click();
  await expect(dialog.getByText('A category called “Everyday movement” already exists.')).toBeVisible();
  await dialog.getByLabel('Name').fill('Seasonal tips');
  await dialog.getByRole('button', { name: 'Add category' }).click();
  await expect(dialog).toBeHidden();
  await expect(catRow('Seasonal tips')).toBeVisible();

  await catRow('Active living').getByRole('button', { name: /^Edit/ }).click();
  dialog = page.getByRole('dialog', { name: 'Edit category' });
  await dialog.getByLabel('Name').fill('Staying active');
  await expect(dialog.getByText('3 articles in this category will show the new name.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Save category' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('category-row').filter({ has: page.getByRole('rowheader', { name: /^Staying active/ }) })).toBeVisible();
  await page.goto('/blogs/articles');
  await expect(row(page, 'Strength training basics for everyday life')).toContainText('Staying active');

  await page.goto('/blogs/categories');
  const before = Number(await page.getByTestId('uncategorized-count').textContent());
  await catRow('Staying active').getByRole('button', { name: /^Delete/ }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Delete “Staying active”?' });
  await expect(confirm).toContainText('will be kept and marked Uncategorized');
  await confirm.getByRole('button', { name: 'Delete category' }).click();
  await expect(catRow('Staying active')).toHaveCount(0);
  await expect(page.getByTestId('uncategorized-count')).toHaveText(String(before + 3));
  await page.goto('/blogs/articles');
  await expect(row(page, 'Strength training basics for everyday life')).toContainText('Uncategorized');
  await expect(page.getByTestId('result-count')).toHaveText('13 articles');
});

test('people: invitation draft, duplicate email, self-protection', async ({ page }) => {
  await page.goto('/people');
  await expect(page.getByText('Roles here are not security')).toBeVisible();

  await page.getByRole('button', { name: 'Prepare invitation' }).click();
  let dialog = page.getByRole('dialog', { name: 'Prepare an invitation draft' });
  await dialog.getByLabel('Name').fill('Sam Sample');
  await dialog.getByLabel('Email address').fill('EDITOR.demo@example.com');
  await dialog.getByRole('button', { name: 'Save invitation draft' }).click();
  await expect(dialog.getByText('Someone on the team already uses this email address.')).toBeVisible();
  await dialog.getByLabel('Email address').fill('sam.sample@example.com');
  await dialog.getByRole('button', { name: 'Save invitation draft' }).click();
  await expect(page.getByText(/No email was sent/)).toBeVisible();
  const samRow = page.getByTestId('person-row').filter({ hasText: 'Sam Sample' });
  await expect(samRow).toContainText('Invitation draft');

  // The signed-in administrator can't remove or demote themselves.
  const me = page.getByTestId('person-row').filter({ hasText: 'Demo Administrator' });
  await expect(me.getByRole('button', { name: /^Remove/ })).toBeDisabled();
  await me.getByRole('button', { name: /^Edit/ }).click();
  dialog = page.getByRole('dialog', { name: 'Edit sample account' });
  await expect(dialog.getByLabel('Client editor')).toBeDisabled();
  await expect(dialog.getByLabel('Status')).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // Edit and remove a sample account.
  await samRow.getByRole('button', { name: /^Edit/ }).click();
  dialog = page.getByRole('dialog', { name: 'Edit sample account' });
  await dialog.getByLabel('Administrator').check();
  await dialog.getByRole('button', { name: 'Save account' }).click();
  await expect(samRow).toContainText('Administrator');
  await samRow.getByRole('button', { name: /^Remove/ }).click();
  await page.getByRole('alertdialog', { name: 'Remove Sam Sample?' }).getByRole('button', { name: 'Remove account' }).click();
  await expect(samRow).toHaveCount(0);
});

test('settings: blog details save; reset restores the sample workspace', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByText('Not connected')).toBeVisible();
  await page.getByLabel('Blog name').fill('');
  await page.getByRole('button', { name: 'Save blog settings' }).click();
  await expect(page.getByText('Enter the blog name.')).toBeVisible();
  await page.getByLabel('Blog name').fill('Stride Notes');
  await page.getByLabel('Default author for new articles').fill('Stride team');
  await page.getByRole('button', { name: 'Save blog settings' }).click();
  await expect(page.getByRole('button', { name: 'Save blog settings' })).toBeDisabled();
  await page.goto('/blogs/articles/new');
  await expect(page.getByLabel('Author')).toHaveValue('Stride team');

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Reset demo workspace…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reset demo workspace' }).click();
  await expect(page.getByLabel('Blog name')).toHaveValue('Stride Blog');
});
