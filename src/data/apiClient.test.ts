import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from './apiClient';
import { DataError } from './errors';

type Call = { url: string; init: RequestInit };

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/** A fake server: answers /csrf with a token and everything else from the queue. */
function setup(responses: Array<Response | Error>, csrf = 'token-1') {
  const calls: Call[] = [];
  let csrfCount = 0;
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    if (url.endsWith('/admin-api/v1/csrf')) {
      csrfCount++;
      return json(200, { csrfToken: `${csrf}-${csrfCount}` });
    }
    const next = responses.shift();
    if (!next) throw new Error('unexpected request ' + url);
    if (next instanceof Error) throw next;
    return next;
  });
  const client = new ApiClient('https://api.example.test', fetchImpl as unknown as typeof fetch);
  return { client, calls, csrfCount: () => csrfCount };
}

const header = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name];

async function rejection(promise: Promise<unknown>): Promise<DataError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('expected a rejection');
}

describe('ApiClient', () => {
  it('sends cookies, JSON and the CSRF token on changes, fetching the token once', async () => {
    const { client, calls, csrfCount } = setup([json(200, { data: 1 }), json(200, { data: 2 }), json(200, { data: 3 })]);

    await client.get('/articles', { query: { page: 2, q: '', status: undefined } });
    await client.post('/articles', { json: { article: { title: 'A' } } });
    await client.put('/articles/x', { json: {} });

    const get = calls[0];
    expect(get.url).toBe('https://api.example.test/admin-api/v1/articles?page=2');
    expect(get.init.credentials).toBe('include');
    expect(header(get, 'X-CSRF-TOKEN')).toBeUndefined();

    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(header(post, 'X-CSRF-TOKEN')).toBe('token-1-1');
    expect(header(post, 'Content-Type')).toBe('application/json');
    expect(post.init.body).toBe(JSON.stringify({ article: { title: 'A' } }));
    expect(csrfCount()).toBe(1);
  });

  it('retries once with a fresh CSRF token after a 419', async () => {
    const { client, calls, csrfCount } = setup([json(419, { code: 'csrf' }), json(200, { ok: true })]);
    await expect(client.post('/categories', { json: { name: 'x' } })).resolves.toEqual({ ok: true });
    expect(csrfCount()).toBe(2);
    expect(header(calls.at(-1)!, 'X-CSRF-TOKEN')).toBe('token-1-2');
  });

  it('reports an ended session (401) to listeners, unless the caller expects it', async () => {
    const { client } = setup([json(401, { code: 'unauthenticated' }), json(401, { code: 'unauthenticated' })]);
    const ended = vi.fn();
    client.onSessionEnded(ended);

    const error = await rejection(client.get('/articles'));
    expect(error.code).toBe('unauthenticated');
    expect(ended).toHaveBeenCalledTimes(1);

    await rejection(client.get('/me', { quietUnauthenticated: true }));
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('maps validation errors to field messages with the server keys', async () => {
    const { client } = setup([json(422, { message: 'x', errors: { title: ['Enter a title.'], coverAlt: ['Describe the image.'] } })]);
    const error = await rejection(client.post('/articles', { json: {} }));
    expect(error.code).toBe('validation');
    expect(error.fieldErrors).toEqual({ title: 'Enter a title.', coverAlt: 'Describe the image.' });
    expect(error.message).toBe('Enter a title.');
  });

  it('maps conflicts, permissions, size, rate limits, missing items and server failures', async () => {
    const { client } = setup([
      json(409, { message: 'Someone else changed this article.', code: 'version_conflict' }),
      json(403, { code: 'forbidden' }),
      json(403, { code: 'origin_not_allowed' }),
      json(413, {}),
      json(429, { message: 'Too many attempts.', code: 'rate_limited' }, { 'Retry-After': '42' }),
      json(404, { code: 'not_found' }),
      json(500, { message: 'SQLSTATE secret detail' }),
    ]);

    const conflict = await rejection(client.put('/articles/a', { json: {} }));
    expect([conflict.code, conflict.reason, conflict.message]).toEqual(['conflict', 'version_conflict', 'Someone else changed this article.']);
    expect((await rejection(client.get('/users'))).code).toBe('forbidden');
    expect((await rejection(client.get('/users'))).message).toMatch(/configuration/);
    expect((await rejection(client.post('/media', { form: new FormData() }))).code).toBe('too-large');
    const limited = await rejection(client.post('/login', { json: {} }));
    expect([limited.code, limited.retryAfter]).toEqual(['rate-limited', 42]);
    expect((await rejection(client.get('/articles/x'))).code).toBe('not-found');
    const server = await rejection(client.get('/articles'));
    expect(server.code).toBe('server');
    expect(server.message).not.toMatch(/SQLSTATE/); // server internals are never shown
  });

  it('turns a network failure into a readable error', async () => {
    const { client } = setup([new TypeError('Failed to fetch')]);
    const error = await rejection(client.get('/articles'));
    expect(error.code).toBe('network');
    expect(error.message).toMatch(/Couldn’t reach the Stride server/);
  });

  it('sends uploads as multipart without forcing a JSON content type', async () => {
    const { client, calls } = setup([json(201, { data: {} })]);
    const form = new FormData();
    form.append('name', 'x');
    await client.post('/media', { form });
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(post.init.body).toBe(form);
    expect(header(post, 'Content-Type')).toBeUndefined();
  });

  it('never stores the CSRF token in browser storage', async () => {
    const { client } = setup([json(200, {})]);
    await client.post('/logout');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });
});
