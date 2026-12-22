import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyDraft, type Article } from '@/features/blogs/model';
import type { Person } from '@/features/people/model';
import { ApiClient } from './apiClient';
import { ApiRepository } from './apiRepository';
import { DataError } from './errors';
import type { AdminRepository } from './repository';

const actor = { id: 'u1', name: 'Ada Admin', role: 'administrator' as const };
const person: Person = { id: 'u1', name: 'Ada Admin', email: 'ada@example.com', role: 'administrator', status: 'active', createdAt: '2026-12-01T00:00:00Z' };

function article(overrides: Partial<Article> = {}): Article {
  return {
    ...emptyDraft('original', 'Stride'),
    id: 'a1',
    status: 'draft',
    title: 'Knee pain',
    slug: 'knee-pain',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    firstPublishedAt: null,
    updatedBy: 'Ada Admin',
    version: 3,
    ...overrides,
  };
}

type Handler = (method: string, path: string, init: RequestInit) => Response | undefined;

function server(handler: Handler) {
  const requests: Array<{ method: string; path: string; body: unknown }> = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const path = url.pathname.replace('/admin-api/v1', '') + url.search;
    const method = init.method ?? 'GET';
    requests.push({ method, path, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body });
    if (path === '/csrf') return Response.json({ csrfToken: 't' });
    const custom = handler(method, path, init);
    if (custom) return custom;
    if (path.startsWith('/articles?')) return Response.json({ data: [article()], meta: { page: 1, perPage: 100, total: 1, lastPage: 1 } });
    if (path === '/categories') return Response.json({ data: [{ id: 'c1', name: 'Recovery', slug: 'recovery', description: '', articleCount: 1 }] });
    if (path === '/media') return Response.json({ data: [] });
    if (path === '/settings/blog') return Response.json({ data: { blogName: 'Stride Journal', blogIntroduction: '', defaultAuthor: 'Stride' } });
    if (path.startsWith('/activity')) return Response.json({ data: [] });
    if (path === '/users') return Response.json({ data: [{ ...person }, { ...person, id: 'u2', status: 'invited' }] });
    return new Response(null, { status: 500 });
  });
  const repository = new ApiRepository(new ApiClient('https://api.example.test', fetchImpl as unknown as typeof fetch));
  return { repository, requests };
}

afterEach(() => vi.useRealTimers());

describe('ApiRepository', () => {
  it('loads nothing before sign-in, then every collection from the server', async () => {
    const { repository, requests } = server(() => undefined);
    await repository.load();
    expect(requests).toHaveLength(0);
    expect(repository.getSnapshot().status).toBe('loading');

    await repository.start({ id: 'u1', capabilities: ['content.manage', 'team.manage', 'settings.manage'], person });
    const snapshot = repository.getSnapshot();
    expect(snapshot.status).toBe('ready');
    if (snapshot.status !== 'ready') return;
    expect(snapshot.persistence.mode).toBe('server');
    expect(snapshot.data.articles[0].version).toBe(3);
    expect(snapshot.data.categories).toEqual([{ id: 'c1', name: 'Recovery', slug: 'recovery', description: '' }]);
    expect(snapshot.data.people.map((p) => p.status)).toEqual(['active', 'invited']);
    expect(window.localStorage.length).toBe(0);
  });

  it('does not ask for the team list without the team capability', async () => {
    const { repository, requests } = server(() => undefined);
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person: { ...person, role: 'editor' } });
    expect(requests.some((r) => r.path === '/users')).toBe(false);
    const snapshot = repository.getSnapshot();
    expect(snapshot.status === 'ready' && snapshot.data.people).toHaveLength(1);
  });

  it('shows an error state when the first load fails, never sample data', async () => {
    const { repository } = server((_m, path) => (path === '/media' ? new Response(null, { status: 503 }) : undefined));
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });
    const snapshot = repository.getSnapshot();
    expect(snapshot.status).toBe('error');
  });

  it('saves with the version the editor loaded and keeps the workspace unchanged on a conflict', async () => {
    const { repository, requests } = server((method, path) =>
      method === 'PUT' && path === '/articles/a1'
        ? Response.json({ message: 'Someone else changed this article since you opened it.', code: 'version_conflict' }, { status: 409 })
        : undefined,
    );
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });

    const error = await repository.saveArticle('a1', { ...emptyDraft('original', 'Stride'), title: 'Mine' }, actor, { version: 2 }).catch((e) => e);
    expect(error).toBeInstanceOf(DataError);
    expect((error as DataError).reason).toBe('version_conflict');
    const put = requests.find((r) => r.method === 'PUT')!;
    expect((put.body as { version: number }).version).toBe(2);
    const snapshot = repository.getSnapshot();
    expect(snapshot.status === 'ready' && snapshot.data.articles[0].title).toBe('Knee pain');
  });

  it('updates the workspace from the server answer after a save', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { repository } = server((method, path) =>
      method === 'POST' && path === '/articles' ? Response.json({ data: article({ id: 'a2', title: 'New one', version: 1 }) }, { status: 201 }) : undefined,
    );
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });
    const saved = await repository.saveArticle(null, { ...emptyDraft('original', 'Stride'), title: 'New one' }, actor);
    expect(saved.id).toBe('a2');
    const snapshot = repository.getSnapshot();
    expect(snapshot.status === 'ready' && snapshot.data.articles.map((a) => a.id)).toEqual(['a2', 'a1']);
  });

  it('uploads the original file as multipart and requires one', async () => {
    const { repository, requests } = server((method, path) =>
      method === 'POST' && path === '/media'
        ? Response.json(
            {
              data: { id: 'm1', name: 'Photo', src: 'https://api.example.test/media/blog/X.png', alt: '', credit: '', width: 100, height: 80, mimeType: 'image/png', sizeBytes: 10, illustrative: false, source: 'upload', uploadedAt: '2026-12-19T00:00:00Z', usedBy: [] },
            },
            { status: 201 },
          )
        : undefined,
    );
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });
    const upload = { name: 'Photo', src: '', alt: 'A therapist guiding a squat', credit: '', width: 100, height: 80, mimeType: 'image/png' as const, sizeBytes: 10 };

    await expect(repository.addMedia(upload)).rejects.toMatchObject({ code: 'validation' });

    const item = await repository.addMedia({ ...upload, file: new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' }) });
    expect(item).not.toHaveProperty('usedBy');
    const body = requests.find((r) => r.method === 'POST' && r.path === '/media')!.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('alt')).toBe('A therapist guiding a squat');
    expect((body.get('file') as File).name).toBe('photo.png');
  });

  it('reports upload validation on the file with the file name', async () => {
    const { repository } = server((method, path) =>
      method === 'POST' && path === '/media' ? Response.json({ errors: { file: ['Upload a JPG, PNG or WebP image.'] } }, { status: 422 }) : undefined,
    );
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });
    const error = (await repository
      .addMedia({ name: 'x', src: '', alt: '', credit: '', width: 1, height: 1, mimeType: 'image/png', sizeBytes: 1, file: new File(['<svg/>'], 'logo.png') })
      .catch((e: unknown) => e)) as DataError;
    expect(error.message).toBe('“logo.png” wasn’t uploaded: Upload a JPG, PNG or WebP image.');
  });

  it('sends people changes in the server’s terms', async () => {
    const { repository, requests } = server((method, path) =>
      method === 'PUT' && path === '/users/u2' ? Response.json({ data: { ...person, id: 'u2', status: 'invited' } }) : undefined,
    );
    await repository.start({ id: 'u1', capabilities: ['content.manage', 'team.manage'], person });
    await (repository as AdminRepository).updatePerson('u2', { name: 'Ed', email: 'ed@example.com', role: 'editor', status: 'invited' }, actor);
    expect((requests.find((r) => r.method === 'PUT')!.body as { status: string }).status).toBe('active');
  });

  it('forgets everything on sign-out', async () => {
    const { repository } = server(() => undefined);
    await repository.start({ id: 'u1', capabilities: ['content.manage'], person });
    repository.stop();
    expect(repository.getSnapshot().status).toBe('loading');
    await expect(repository.resetWorkspace()).rejects.toMatchObject({ code: 'forbidden' });
  });
});
