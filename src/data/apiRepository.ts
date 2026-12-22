import type { ActivityEntry } from '@/features/activity/model';
import type { Article, ArticleDraft, Category } from '@/features/blogs/model';
import type { MediaEdit, MediaItem } from '@/features/media/model';
import type { Person, PersonStatus } from '@/features/people/model';
import type { WorkspaceSettings } from '@/features/settings/model';
import type { ApiClient } from './apiClient';
import { DataError } from './errors';
import type { AdminRepository, CategoryInput, MediaUpload, PersonInput, SaveOptions } from './repository';
import type { Actor, WorkspaceData, WorkspaceSnapshot } from './types';

/**
 * AdminRepository backed by the Stride Laravel API (/admin-api/v1). The server is the only source of truth: nothing is
 * kept in browser storage, and there is no fallback to sample data.
 *
 *  - The workspace loads only after sign-in (`start`), and is cleared on sign-out (`stop`).
 *  - Every change goes to the server first. The local snapshot is updated from the server's answer, then everything is
 *    re-read in the background so counts, activity and media usage stay correct.
 *  - Article saves send the version the editor loaded; the server refuses to overwrite a newer one.
 *  - Validation errors come back with the same field keys the editor uses.
 */
export interface SignedInAccount {
  id: string;
  capabilities: string[];
  person: Person;
}

type ServerPerson = Omit<Person, 'status'> & { status: 'active' | 'invited' | 'inactive' };
type ServerArticle = Article & { version: number };
type ServerCategory = Category & { articleCount?: number };
type ServerMedia = MediaItem & { usedBy?: string[] };

interface Page<T> {
  data: T[];
  meta: { page: number; perPage: number; total: number; lastPage: number };
}

const ARTICLE_PAGE_SIZE = 100;
/** Safety cap on how many article pages the workspace reads (10 000 articles). */
const MAX_ARTICLE_PAGES = 100;
const ACTIVITY_LIMIT = 40;

function personFromServer(p: ServerPerson): Person {
  return { ...p, status: p.status as PersonStatus };
}

function articleBody(draft: ArticleDraft) {
  return {
    kind: draft.kind,
    title: draft.title,
    slug: draft.slug,
    summary: draft.summary,
    categoryId: draft.categoryId,
    tags: draft.tags,
    author: draft.author,
    publishedOn: draft.publishedOn,
    coverMediaId: draft.coverMediaId,
    coverAlt: draft.coverAlt,
    coverCredit: draft.coverCredit,
    featured: draft.featured,
    seoTitle: draft.seoTitle,
    metaDescription: draft.metaDescription,
    bodyHtml: draft.kind === 'original' ? draft.bodyHtml : '',
    externalPublisher: draft.externalPublisher,
    externalUrl: draft.externalUrl,
  };
}

export class ApiRepository implements AdminRepository {
  private snapshot: WorkspaceSnapshot = { status: 'loading' };
  private readonly listeners = new Set<() => void>();
  private account: SignedInAccount | null = null;
  private generation = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private emailSent: boolean | null = null;

  constructor(private readonly api: ApiClient) {}

  // ---------------------------------------------------------------- snapshot

  getSnapshot = (): WorkspaceSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(snapshot: WorkspaceSnapshot) {
    this.snapshot = snapshot;
    this.listeners.forEach((listener) => listener());
  }

  private data(): WorkspaceData {
    if (this.snapshot.status !== 'ready') throw new DataError('server', 'The workspace is still loading. Try again in a moment.');
    return this.snapshot.data;
  }

  private patch(fn: (data: WorkspaceData) => WorkspaceData) {
    if (this.snapshot.status === 'ready') this.set({ ...this.snapshot, data: fn(this.snapshot.data) });
  }

  // ---------------------------------------------------------------- lifecycle

  /** Called by the session provider once the signed-in account is known. */
  start(account: SignedInAccount): Promise<void> {
    const changedAccount = this.account?.id !== account.id;
    this.account = account;
    if (changedAccount || this.snapshot.status !== 'ready') {
      this.set({ status: 'loading' });
      return this.load();
    }
    return Promise.resolve();
  }

  /** Signed out: forget everything that was loaded. */
  stop() {
    this.generation++;
    this.account = null;
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.set({ status: 'loading' });
  }

  async load(): Promise<void> {
    if (!this.account) return; // nothing to load until someone signs in
    const generation = ++this.generation;
    try {
      const data = await this.fetchAll();
      if (generation === this.generation) this.set({ status: 'ready', data, persistence: { mode: 'server' } });
    } catch (error) {
      if (generation !== this.generation) return;
      // Keep showing what is already loaded if a background refresh fails; only a first load shows an error page.
      if (this.snapshot.status === 'ready') return;
      const message = error instanceof DataError ? error.message : 'The content couldn’t be loaded.';
      this.set({ status: 'error', message, recoverable: true });
    }
  }

  /** Re-read everything shortly after a change (counts, usage and activity are derived on the server). */
  private scheduleRefresh() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.load();
    }, 400);
  }

  private async fetchAll(): Promise<WorkspaceData> {
    const account = this.account!;
    const canManageTeam = account.capabilities.includes('team.manage');
    const [articles, categories, media, settings, activity, people] = await Promise.all([
      this.fetchArticles(),
      this.api.get<{ data: ServerCategory[] }>('/categories'),
      this.api.get<{ data: ServerMedia[] }>('/media'),
      this.api.get<{ data: WorkspaceSettings }>('/settings/blog'),
      this.api.get<{ data: ActivityEntry[] }>('/activity', { query: { limit: ACTIVITY_LIMIT } }),
      canManageTeam ? this.api.get<{ data: ServerPerson[] }>('/users') : Promise.resolve({ data: [account.person as ServerPerson] }),
    ]);
    return {
      version: 1,
      articles,
      categories: categories.data.map(({ id, name, slug, description }) => ({ id, name, slug, description })),
      media: media.data.map(({ usedBy: _usedBy, ...item }) => item),
      people: people.data.map(personFromServer),
      settings: settings.data,
      activity: activity.data,
    };
  }

  private async fetchArticles(): Promise<Article[]> {
    const all: Article[] = [];
    for (let page = 1; page <= MAX_ARTICLE_PAGES; page++) {
      const result = await this.api.get<Page<ServerArticle>>('/articles', { query: { page, perPage: ARTICLE_PAGE_SIZE, sort: 'updated' } });
      all.push(...result.data);
      if (page >= result.meta.lastPage) break;
    }
    return all;
  }

  private upsertArticle(article: Article) {
    this.patch((d) => ({
      ...d,
      articles: d.articles.some((a) => a.id === article.id) ? d.articles.map((a) => (a.id === article.id ? article : a)) : [article, ...d.articles],
    }));
    this.scheduleRefresh();
  }

  // ---------------------------------------------------------------- articles

  async saveArticle(id: string | null, draft: ArticleDraft, _actor: Actor, options: SaveOptions = {}): Promise<Article> {
    const result = id
      ? await this.api.put<{ data: ServerArticle }>(`/articles/${encodeURIComponent(id)}`, {
          json: { article: articleBody(draft), version: this.versionFor(id, options) },
        })
      : await this.api.post<{ data: ServerArticle }>('/articles', { json: { article: articleBody(draft) } });
    this.upsertArticle(result.data);
    return result.data;
  }

  async publishArticle(id: string | null, draft: ArticleDraft, _actor: Actor, options: SaveOptions = {}): Promise<Article> {
    const result = id
      ? await this.api.post<{ data: ServerArticle }>(`/articles/${encodeURIComponent(id)}/publish`, {
          json: { article: articleBody(draft), version: this.versionFor(id, options) },
        })
      : await this.api.post<{ data: ServerArticle }>('/articles/publish', { json: { article: articleBody(draft) } });
    this.upsertArticle(result.data);
    return result.data;
  }

  /** The version the editor loaded; falls back to the one in the workspace for callers that don't pass it. */
  private versionFor(id: string, options: SaveOptions): number | undefined {
    return options.version ?? this.data().articles.find((a) => a.id === id)?.version;
  }

  async unpublishArticle(id: string): Promise<Article> {
    return this.transition(id, 'unpublish');
  }

  async restoreArticle(id: string): Promise<Article> {
    return this.transition(id, 'restore');
  }

  async duplicateArticle(id: string): Promise<Article> {
    return this.transition(id, 'duplicate');
  }

  private async transition(id: string, action: 'unpublish' | 'restore' | 'duplicate'): Promise<Article> {
    const result = await this.api.post<{ data: ServerArticle }>(`/articles/${encodeURIComponent(id)}/${action}`);
    this.upsertArticle(result.data);
    return result.data;
  }

  async archiveArticles(ids: string[]): Promise<number> {
    const result = await this.api.post<{ archived: number }>('/articles/archive', { json: { ids } });
    const now = new Date().toISOString();
    this.patch((d) => ({
      ...d,
      articles: d.articles.map((a) => (ids.includes(a.id) && a.status !== 'archived' ? { ...a, status: 'archived', featured: false, updatedAt: now } : a)),
    }));
    this.scheduleRefresh();
    return result.archived;
  }

  async deleteArticle(id: string): Promise<void> {
    await this.api.delete(`/articles/${encodeURIComponent(id)}`, { query: { confirm: 1 } });
    this.patch((d) => ({ ...d, articles: d.articles.filter((a) => a.id !== id) }));
    this.scheduleRefresh();
  }

  // ---------------------------------------------------------------- categories

  async createCategory(input: CategoryInput): Promise<Category> {
    const { data } = await this.api.post<{ data: ServerCategory }>('/categories', { json: input });
    const category = { id: data.id, name: data.name, slug: data.slug, description: data.description };
    this.patch((d) => ({ ...d, categories: [...d.categories, category] }));
    this.scheduleRefresh();
    return category;
  }

  async updateCategory(id: string, input: CategoryInput): Promise<Category> {
    const { data } = await this.api.put<{ data: ServerCategory }>(`/categories/${encodeURIComponent(id)}`, { json: input });
    const category = { id: data.id, name: data.name, slug: data.slug, description: data.description };
    this.patch((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? category : c)) }));
    this.scheduleRefresh();
    return category;
  }

  async deleteCategory(id: string): Promise<number> {
    const { moved } = await this.api.delete<{ moved: number }>(`/categories/${encodeURIComponent(id)}`);
    this.patch((d) => ({
      ...d,
      categories: d.categories.filter((c) => c.id !== id),
      articles: d.articles.map((a) => (a.categoryId === id ? { ...a, categoryId: null } : a)),
    }));
    this.scheduleRefresh();
    return moved;
  }

  // ---------------------------------------------------------------- media

  async addMedia(upload: MediaUpload): Promise<MediaItem> {
    if (!upload.file) throw new DataError('validation', 'Choose an image to upload.');
    const form = new FormData();
    form.append('file', upload.file, upload.file.name);
    form.append('name', upload.name);
    form.append('alt', upload.alt);
    form.append('credit', upload.credit);
    let result: { data: ServerMedia };
    try {
      result = await this.api.post<{ data: ServerMedia }>('/media', { form, timeoutMs: 120_000 });
    } catch (error) {
      // The upload endpoint reports file problems on "file"; show them as the upload's message.
      if (error instanceof DataError && error.code === 'validation' && error.fieldErrors?.file) {
        throw new DataError('validation', `“${upload.file.name}” wasn’t uploaded: ${error.fieldErrors.file}`, error.fieldErrors);
      }
      throw error;
    }
    const { usedBy: _usedBy, ...item } = result.data;
    this.patch((d) => ({ ...d, media: [item, ...d.media] }));
    this.scheduleRefresh();
    return item;
  }

  async updateMedia(id: string, edit: MediaEdit): Promise<MediaItem> {
    const { data } = await this.api.put<{ data: ServerMedia }>(`/media/${encodeURIComponent(id)}`, { json: edit });
    const { usedBy: _usedBy, ...item } = data;
    this.patch((d) => ({ ...d, media: d.media.map((m) => (m.id === id ? item : m)) }));
    this.scheduleRefresh();
    return item;
  }

  async deleteMedia(id: string): Promise<void> {
    await this.api.delete(`/media/${encodeURIComponent(id)}`);
    this.patch((d) => ({ ...d, media: d.media.filter((m) => m.id !== id) }));
    this.scheduleRefresh();
  }

  // ---------------------------------------------------------------- people

  async createInvitationDraft(input: PersonInput): Promise<Person> {
    const result = await this.api.post<{ data: ServerPerson; emailSent: boolean }>('/invitations', {
      json: { name: input.name, email: input.email, role: input.role },
    });
    this.emailSent = result.emailSent;
    const person = personFromServer(result.data);
    this.patch((d) => ({ ...d, people: [...d.people, person] }));
    this.scheduleRefresh();
    return person;
  }

  lastInvitationEmailSent(): boolean | null {
    return this.emailSent;
  }

  async resendInvitation(id: string): Promise<boolean> {
    const result = await this.api.post<{ emailSent: boolean }>(`/users/${encodeURIComponent(id)}/resend-invitation`);
    this.scheduleRefresh();
    return result.emailSent;
  }

  async updatePerson(id: string, input: PersonInput): Promise<Person> {
    // The server keeps an invited account invited until the person accepts; "inactive" disables any account.
    const status = input.status === 'inactive' ? 'inactive' : 'active';
    const { data } = await this.api.put<{ data: ServerPerson }>(`/users/${encodeURIComponent(id)}`, {
      json: { name: input.name, email: input.email, role: input.role, status },
    });
    const person = personFromServer(data);
    this.patch((d) => ({ ...d, people: d.people.map((p) => (p.id === id ? person : p)) }));
    this.scheduleRefresh();
    return person;
  }

  async removePerson(id: string): Promise<void> {
    await this.api.delete(`/users/${encodeURIComponent(id)}`);
    this.patch((d) => ({ ...d, people: d.people.filter((p) => p.id !== id) }));
    this.scheduleRefresh();
  }

  // ---------------------------------------------------------------- settings

  async updateSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings> {
    const { data } = await this.api.put<{ data: WorkspaceSettings }>('/settings/blog', { json: settings });
    this.patch((d) => ({ ...d, settings: data }));
    this.scheduleRefresh();
    return data;
  }

  /** Demo-only operation; the API never resets content. */
  async resetWorkspace(): Promise<void> {
    throw new DataError('forbidden', 'Resetting is only available in the demo.');
  }

  storageUsage(): number {
    return 0;
  }
}
