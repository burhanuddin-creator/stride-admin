import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';

/** Written by e2e-api/server.mjs for this run: the throwaway backend's folder and environment. */
type State = { backend: string; php: string; env: Record<string, string> };

export const API = 'http://localhost:8010';
export const SESSION_COOKIE = 'stride_admin_e2e_session';
/** Test-only password for throwaway local accounts (never used anywhere else). */
export const PASSWORD = 'local e2e passphrase 2468';

function state(): State {
  return JSON.parse(readFileSync(path.join(tmpdir(), 'stride-admin-api-e2e', 'state.json'), 'utf8')) as State;
}

/** Runs an artisan command against the throwaway backend and returns the single-use link it prints. */
export function artisanLink(...args: string[]): string {
  const s = state();
  const out = execFileSync(s.php, ['-d', 'variables_order=EGPCS', 'artisan', ...args, '--no-ansi'], {
    cwd: s.backend,
    env: { ...process.env, ...s.env },
  }).toString();
  const link = out.match(/http:\/\/localhost:3101\/accept-invitation\?\S+/)?.[0];
  if (!link) throw new Error(`no invitation link in the output of artisan ${args[0]}`);
  return link;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

export async function acceptInvitation(page: Page, link: string) {
  await page.goto(link);
  await page.getByLabel('New password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repeat the new password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Set password and sign in' }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

/** A same-origin-policy-respecting call from the admin page itself (credentials + CSRF), as the app makes them. */
export async function apiFromPage(page: Page, method: string, apiPath: string, opts: { csrf?: boolean } = {}) {
  return page.evaluate(
    async ({ api, method, apiPath, csrf }) => {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (csrf) {
        const t = await fetch(`${api}/admin-api/v1/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } });
        headers['X-CSRF-TOKEN'] = ((await t.json()) as { csrfToken: string }).csrfToken;
      }
      const r = await fetch(`${api}/admin-api/v1${apiPath}`, { method, credentials: 'include', headers });
      let body: unknown = null;
      try {
        body = await r.json();
      } catch {
        body = null;
      }
      return { status: r.status, body: body as Record<string, unknown> | null };
    },
    { api: API, method, apiPath, csrf: opts.csrf ?? true },
  );
}

/** A valid solid-colour PNG (the API needs at least 50×50 px and checks the real image content). */
export function pngImage(width = 120, height = 80): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x5a)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
