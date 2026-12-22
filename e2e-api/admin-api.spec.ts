import { expect, test, type Page, type Request } from '@playwright/test';
import { API, PASSWORD, SESSION_COOKIE, acceptInvitation, apiFromPage, artisanLink, pngImage, signIn } from './support';

/**
 * Real browser + real (local, throwaway) Laravel API. Runs in order against one database: the first administrator is
 * created with the same artisan command as in production, everything else through the admin UI.
 * All data is disposable and uses example.test addresses; no email is sent (delivery off).
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = { name: 'E2E Administrator', email: 'admin.e2e@example.test' };
const EDITOR = { name: 'E2E Editor', email: 'editor.e2e@example.test' };
const ARTICLE = { title: 'E2E integration article', slug: 'e2e-integration-article' };
const CATEGORY = 'E2E Recovery';

const row = (page: Page, title: string) => page.getByTestId('article-row').filter({ has: page.getByRole('link', { name: title, exact: true }) });

async function publicArticle(page: Page, slug: string) {
  return page.request.get(`${API}/api/v1/blog/articles/${slug}`, { headers: { Accept: 'application/json' } });
}

test('first administrator: invitation link, CSRF initialisation and sign-in', async ({ page }) => {
  await acceptInvitation(page, artisanLink('stride:admin:create-first', `--name=${ADMIN.name}`, `--email=${ADMIN.email}`));
  await expect(page.getByTestId('current-account')).toContainText(ADMIN.name);

  // The link is single use.
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page).toHaveURL(/\/login$/);

  // Sign-in fetches a CSRF token first and sends it with the login request.
  const calls: Request[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(`${API}/admin-api/`)) calls.push(r);
  });
  await signIn(page, ADMIN.email);
  const login = calls.find((r) => r.method() === 'POST' && r.url().endsWith('/admin-api/v1/login'));
  expect(login, 'login request').toBeTruthy();
  expect(login!.headers()['x-csrf-token']).toBeTruthy();
  const csrfIndex = calls.findIndex((r) => r.method() === 'GET' && r.url().endsWith('/admin-api/v1/csrf'));
  expect(csrfIndex).toBeGreaterThanOrEqual(0);
  expect(csrfIndex).toBeLessThan(calls.indexOf(login!));

  // A write without the token is refused by the server.
  const noToken = await apiFromPage(page, 'POST', '/logout', { csrf: false });
  expect(noToken.status).toBe(419);
  // The session cookie is HttpOnly (not readable by page scripts).
  expect(await page.evaluate(() => document.cookie)).not.toContain(SESSION_COOKIE);
});

test('the session survives a reload and a new tab', async ({ page, context }) => {
  await signIn(page, ADMIN.email);
  await page.reload();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByTestId('current-account')).toContainText(ADMIN.name);

  const second = await context.newPage();
  await second.goto('/blogs/articles');
  await expect(second).toHaveURL(/\/blogs\/articles$/);
  await expect(second.getByTestId('current-account')).toContainText(ADMIN.name);
});

test('administrator: upload, save, publish, public read, referenced-image protection, unpublish', async ({ page }) => {
  await signIn(page, ADMIN.email);

  // Category.
  await page.goto('/blogs/categories');
  await page.getByRole('button', { name: 'Add category' }).click();
  const catDialog = page.getByRole('dialog', { name: 'Add category' });
  await catDialog.getByLabel('Name').fill(CATEGORY);
  await catDialog.getByRole('button', { name: 'Add category' }).click();
  await expect(catDialog).toBeHidden();

  // Upload (the server checks the real image content).
  await page.goto('/media');
  await page.getByTestId('media-file-input').setInputFiles({ name: 'e2e-cover.png', mimeType: 'image/png', buffer: pngImage() });
  const details = page.getByRole('dialog', { name: 'Image details' });
  await expect(details).toBeVisible();
  await details.getByLabel('Image description (alt text)').fill('A plain grey test rectangle');
  await details.getByRole('button', { name: 'Save details' }).click();
  await expect(details).toBeHidden();
  await expect(page.getByTestId('media-card')).toHaveCount(1);

  // An SVG is refused by the server.
  await page
    .getByTestId('media-file-input')
    .setInputFiles({ name: 'vector.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
  await expect(page.getByRole('alert').filter({ hasText: /vector\.svg/ }).first()).toBeVisible();
  await expect(page.getByTestId('media-card')).toHaveCount(1);

  // Draft.
  await page.goto('/blogs/articles/new');
  await page.getByLabel('Title', { exact: true }).fill(ARTICLE.title);
  await expect(page.getByLabel('URL slug')).toHaveValue(ARTICLE.slug);
  await page.getByLabel('Short summary').fill('A disposable article created by the local integration tests.');
  await page.getByLabel('Category').selectOption({ label: CATEGORY });
  await page.locator('#article-body').click();
  await page.keyboard.type('Body text written in a real browser.');
  await page.getByRole('button', { name: 'Choose image' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a cover image' });
  await picker.getByRole('button', { name: /e2e/i }).first().click();
  await picker.getByRole('button', { name: 'Use as cover image' }).click();
  await expect(picker).toBeHidden();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/blogs\/articles\/(?!new)[^/]+$/);
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);
  expect((await publicArticle(page, ARTICLE.slug)).status()).toBe(404);

  // Publish → public.
  await page.getByRole('button', { name: 'Publish…' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Publish this article?' });
  await confirm.getByRole('button', { name: 'Publish article' }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByText('Published', { exact: true }).first()).toBeVisible();

  const live = await publicArticle(page, ARTICLE.slug);
  expect(live.status()).toBe(200);
  expect(live.headers()['cache-control']).toContain('no-cache');
  const body = (await live.json()) as { data: { title: string; bodyHtml: string; cover: { url: string } | null } };
  expect(body.data.title).toBe(ARTICLE.title);
  expect(body.data.bodyHtml).toContain('Body text written in a real browser.');
  const image = await page.request.get(body.data.cover!.url);
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
  expect(image.headers()['x-content-type-options']).toBe('nosniff');

  // The cover cannot be deleted: disabled in the UI and refused by the server.
  await page.goto('/media');
  await page.getByTestId('media-card').first().click();
  const media = page.getByRole('dialog', { name: 'Image details' });
  await expect(media.getByRole('link', { name: ARTICLE.title })).toBeVisible();
  await expect(media.getByRole('button', { name: 'Delete image' })).toBeDisabled();
  const list = await apiFromPage(page, 'GET', '/media', { csrf: false });
  const mediaId = (list.body!.data as { id: string }[])[0].id;
  const refused = await apiFromPage(page, 'DELETE', `/media/${mediaId}`);
  expect(refused.status).toBe(409);
  expect(refused.body!.code).toBe('media_in_use');

  // Unpublish → gone from the public detail and list immediately.
  await page.goto('/blogs/articles');
  await row(page, ARTICLE.title).getByRole('button', { name: `More actions for “${ARTICLE.title}”` }).click();
  await page.getByRole('menuitem', { name: 'Unpublish' }).click();
  await page.getByRole('alertdialog', { name: 'Unpublish this article?' }).getByRole('button', { name: 'Unpublish' }).click();
  await expect(row(page, ARTICLE.title)).toContainText('Draft');
  expect((await publicArticle(page, ARTICLE.slug)).status()).toBe(404);
  const publicList = await page.request.get(`${API}/api/v1/blog/articles`);
  expect(((await publicList.json()) as { meta: { total: number } }).meta.total).toBe(0);
});

test('editor: invited by the administrator; content allowed, team and settings refused by the server', async ({ page, browser }) => {
  await signIn(page, ADMIN.email);
  await page.goto('/people');
  await page.getByRole('button', { name: 'Invite someone' }).click();
  const invite = page.getByRole('dialog', { name: 'Invite a team member' });
  await invite.getByLabel('Name').fill(EDITOR.name);
  await invite.getByLabel('Email address').fill(EDITOR.email);
  await invite.getByLabel(/Client editor/).check();
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  await expect(invite).toBeHidden();

  // Email is off: the link comes from the server command, as in production.
  const editorContext = await browser.newContext();
  const editor = await editorContext.newPage();
  await acceptInvitation(editor, artisanLink('stride:admin:invite-link', EDITOR.email));
  await expect(editor.getByTestId('current-account')).toContainText('Client editor');
  await expect(editor.getByRole('link', { name: 'People & access' })).toHaveCount(0);

  expect((await apiFromPage(editor, 'GET', '/articles', { csrf: false })).status).toBe(200);
  expect((await apiFromPage(editor, 'GET', '/users', { csrf: false })).status).toBe(403);
  expect((await apiFromPage(editor, 'POST', '/invitations')).status).toBe(403);
  expect((await apiFromPage(editor, 'PUT', '/settings/blog')).status).toBe(403);
  await editorContext.close();
});

test('an expired session is recovered without losing unsaved text', async ({ page, context }) => {
  await signIn(page, ADMIN.email);
  await page.goto('/blogs/articles');
  await row(page, ARTICLE.title).getByRole('link', { name: /^Edit/ }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);

  const unsaved = 'E2E article after re-authentication';
  await page.getByLabel('Title', { exact: true }).fill(unsaved);
  await page.locator('#article-body').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Typed while the session expired.');

  // The server-side session disappears (expiry, as seen by the browser: the cookie is gone).
  await context.clearCookies({ name: SESSION_COOKIE });
  await page.getByRole('button', { name: 'Save draft' }).click();

  const dialog = page.getByRole('alertdialog', { name: 'Sign in again to continue' });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(unsaved);
  await dialog.getByLabel('Password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expect(dialog).toBeHidden();

  // Nothing typed was lost; saving again works.
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(unsaved);
  await expect(page.locator('#article-body')).toContainText('Typed while the session expired.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved/);
  await page.reload();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(unsaved);
  await expect(page.locator('#article-body')).toContainText('Typed while the session expired.');
});

test('logout invalidates the session on the server', async ({ page, context }) => {
  await signIn(page, ADMIN.email);
  const before = (await context.cookies(API)).find((c) => c.name === SESSION_COOKIE);
  expect(before, 'session cookie').toBeTruthy();
  expect(before!.httpOnly).toBe(true);

  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await apiFromPage(page, 'GET', '/me', { csrf: false })).status).toBe(401);

  // Replaying the old session cookie does not bring the session back.
  await context.addCookies([before!]);
  expect((await apiFromPage(page, 'GET', '/me', { csrf: false })).status).toBe(401);
  await page.goto('/overview');
  await expect(page).toHaveURL(/\/login/);
});
