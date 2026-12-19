import { expect, test } from '@playwright/test';
import { enterDemo } from './helpers';

test.describe('Login (simulated)', () => {
  test('real sign-in never accepts credentials and nothing is stored', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('This is a Phase 1 UI demonstration')).toBeVisible();

    // Validation.
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Enter your email address.')).toBeVisible();
    await expect(page.getByText('Enter your password.')).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeFocused();

    // Show / hide password.
    const password = page.getByLabel('Password', { exact: true });
    await password.fill('not-a-real-password');
    await expect(password).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(password).toHaveAttribute('type', 'password');

    // Arbitrary credentials are rejected with an explanation.
    await page.getByLabel('Email address').fill('someone@example.com');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Sign-in is simulated in Phase 1')).toBeVisible();
    await expect(page.getByText(/Secure accounts arrive in Phase 2/)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(password).toHaveValue('');

    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(stored).not.toContain('not-a-real-password');
  });

  test('forgot password shows a demo-only reset screen', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await page.getByRole('button', { name: 'Request reset link' }).click();
    await expect(page.getByText('Enter your email address.')).toBeVisible();
    await page.getByLabel('Email address').fill('editor.demo@example.com');
    await page.getByRole('button', { name: 'Request reset link' }).click();
    await expect(page.getByText('Demo only — no email was sent')).toBeVisible();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('admin pages require a demo session', async ({ page }) => {
    await page.goto('/blogs/articles');
    await expect(page).toHaveURL(/\/login\?next=%2Fblogs%2Farticles/);
    await page.getByRole('button', { name: /Administrator demo/ }).click();
    await expect(page).toHaveURL(/\/blogs\/articles$/);
  });
});

test.describe('Roles', () => {
  test('administrator sees team management and account details; sign out works', async ({ page }) => {
    await enterDemo(page, 'administrator');
    const nav = page.getByRole('navigation', { name: 'Main', exact: true });
    for (const name of ['Overview', 'All articles', 'Categories', 'Media library', 'People & access', 'Settings']) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
    const account = page.getByTestId('current-account');
    await expect(account).toContainText('Demo Administrator');
    await expect(account).toContainText('Administrator');
    await expect(page.getByText('UI demo').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Live website/ })).toHaveAttribute('href', 'https://stridephysical.com');

    await nav.getByRole('link', { name: 'People & access' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'People & access' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prepare invitation' })).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/overview');
    await expect(page).toHaveURL(/\/login/);
  });

  test('client editor has content tools but no team management', async ({ page }) => {
    await enterDemo(page, 'editor');
    const nav = page.getByRole('navigation', { name: 'Main', exact: true });
    await expect(nav.getByRole('link', { name: 'All articles' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Media library' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'People & access' })).toHaveCount(0);
    await expect(page.getByTestId('current-account')).toContainText('Client editor');

    await page.goto('/people');
    await expect(page.getByRole('heading', { name: 'Administrators only' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prepare invitation' })).toHaveCount(0);

    await page.goto('/settings');
    await expect(page.getByRole('button', { name: 'Save blog settings' })).toHaveCount(0);
    await expect(page.getByText('Only administrators can reset the demo workspace.')).toBeVisible();
    await expect(page.getByText('Not connected')).toBeVisible();
  });
});
