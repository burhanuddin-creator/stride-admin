import { ACTIVITY_LIMIT, type ActivityEntry } from '@/features/activity/model';
import { can } from '@/features/auth/permissions';
import { LIMITS, mediaIdsUsedBy, type Article, type ArticleDraft, type Category } from '@/features/blogs/model';
import { FIELD_ORDER, hasErrors, validateArticle, type ArticleErrors } from '@/features/blogs/validation';
import type { MediaItem } from '@/features/media/model';
import { EMAIL_PATTERN, normaliseEmail, type Person } from '@/features/people/model';
import { SETTINGS_LIMITS, type WorkspaceSettings } from '@/features/settings/model';
import { createId } from '@/lib/ids';
import { htmlToText, sanitizeArticleHtml } from '@/lib/sanitize';
import { slugify, uniqueSlug } from '@/lib/slug';
import { fillMediaSources, stripEmbeddedSources } from './bodyMedia';
import { createBrowserStore, type KeyValueStore } from './browserStorage';
import { DataError } from './errors';
import type { AdminRepository, CategoryInput, MediaUpload, PersonInput } from './repository';
import { createSampleWorkspace } from './seed';
import type { Actor, WorkspaceData, WorkspaceSnapshot } from './types';

export const STORAGE_PREFIX = 'stride-admin-demo:';
const WORKSPACE_KEY = `${STORAGE_PREFIX}workspace:v1`;

/** A short pause so saving states are visible, as they will be against the real API. */
const LATENCY_MS = 180;
const wait = (ms = LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

type ActivityInput = Omit<ActivityEntry, 'id' | 'at' | 'actorName'>;

function isWorkspaceData(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<WorkspaceData>;
  return (
    v.version === 1 &&
    Array.isArray(v.articles) &&
    Array.isArray(v.categories) &&
    Array.isArray(v.media) &&
    Array.isArray(v.people) &&
    Array.isArray(v.activity) &&
    !!v.settings &&
    typeof v.settings === 'object'
  );
}

function fieldErrorsMessage(errors: ArticleErrors): string {
  const count = Object.keys(errors).length;
  return count === 1 ? 'Fix 1 problem before continuing.' : `Fix ${count} problems before continuing.`;
}

export class LocalRepository implements AdminRepository {
  private snapshot: WorkspaceSnapshot = { status: 'loading' };
  private listeners = new Set<() => void>();
  private store: KeyValueStore | null = null;
  private onStorageEvent = (event: StorageEvent) => {
    if (event.key === WORKSPACE_KEY && this.snapshot.status === 'ready') this.readFromStore();
  };

  // ---------- Reading ----------

  getSnapshot = (): WorkspaceSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async load(): Promise<void> {
    if (!this.store) {
      this.store = createBrowserStore();
      window.addEventListener('storage', this.onStorageEvent);
    }
    await wait(120);
    this.readFromStore();
  }

  storageUsage(): number {
    return this.store?.usage(STORAGE_PREFIX) ?? 0;
  }

  private readFromStore() {
    const store = this.requireStore();
    const raw = store.read(WORKSPACE_KEY);
    if (raw === null) {
      const data = createSampleWorkspace();
      try {
        store.write(WORKSPACE_KEY, this.serialise(data));
      } catch {
        /* Keep working in memory; the next successful save will persist. */
      }
      this.set({ status: 'ready', data, persistence: store.persistence });
      return;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isWorkspaceData(parsed)) throw new Error('shape');
      parsed.articles = parsed.articles.map((a) => ({ ...a, bodyHtml: fillMediaSources(a.bodyHtml, parsed.media) }));
      this.set({ status: 'ready', data: parsed, persistence: store.persistence });
    } catch {
      this.set({
        status: 'error',
        message: 'The saved demo workspace in this browser could not be read (it may be from an older version).',
        recoverable: true,
      });
    }
  }

  private set(snapshot: WorkspaceSnapshot) {
    this.snapshot = snapshot;
    this.listeners.forEach((l) => l());
  }

  private requireStore(): KeyValueStore {
    if (!this.store) throw new DataError('storage-unavailable', 'The workspace has not loaded yet.');
    return this.store;
  }

  private data(): WorkspaceData {
    if (this.snapshot.status !== 'ready') throw new DataError('storage-unavailable', 'The workspace is not available.');
    return this.snapshot.data;
  }

  private serialise(data: WorkspaceData): string {
    return JSON.stringify({
      ...data,
      articles: data.articles.map((a) => ({ ...a, bodyHtml: stripEmbeddedSources(a.bodyHtml) })),
    });
  }

  /** Persist first; only when the browser accepted the write does the in-memory state change. */
  private commit(next: WorkspaceData, actor: Actor | null, activity?: ActivityInput) {
    const store = this.requireStore();
    let data = next;
    if (activity) {
      const entry: ActivityEntry = {
        id: createId('act'),
        at: new Date().toISOString(),
        actorName: actor?.name ?? 'Demo',
        ...activity,
      };
      data = { ...next, activity: [entry, ...next.activity].slice(0, ACTIVITY_LIMIT) };
    }
    store.write(WORKSPACE_KEY, this.serialise(data));
    this.set({ status: 'ready', data, persistence: store.persistence });
  }

  private requireRole(actor: Actor, capability: Parameters<typeof can>[1]) {
    // UI-level check only. Phase 2: Laravel policies enforce this server-side.
    if (!can(actor.role, capability)) throw new DataError('forbidden', 'Your role cannot make this change.');
  }

  private findArticle(id: string): Article {
    const article = this.data().articles.find((a) => a.id === id);
    if (!article) throw new DataError('not-found', 'This article no longer exists. It may have been deleted.');
    return article;
  }

  // ---------- Articles ----------

  private prepare(draft: ArticleDraft, mode: 'draft' | 'publish', selfId: string | null): ArticleDraft {
    const data = this.data();
    const bodyHtml = draft.kind === 'original' ? sanitizeArticleHtml(draft.bodyHtml) : '';
    const clean: ArticleDraft = {
      ...draft,
      title: draft.title.trim(),
      slug: draft.slug.trim() || slugify(draft.title),
      summary: draft.summary.trim(),
      author: draft.author.trim(),
      tags: [...new Set(draft.tags.map((t) => t.trim()).filter(Boolean))],
      coverAlt: draft.coverAlt.trim(),
      coverCredit: draft.coverCredit.trim(),
      seoTitle: draft.seoTitle.trim(),
      metaDescription: draft.metaDescription.trim(),
      externalPublisher: draft.kind === 'external' ? draft.externalPublisher.trim() : '',
      externalUrl: draft.kind === 'external' ? draft.externalUrl.trim() : '',
      bodyHtml,
    };
    const errors = validateArticle(clean, mode, {
      articles: data.articles,
      categories: data.categories,
      media: data.media,
      selfId,
      bodyTextLength: htmlToText(bodyHtml).length,
    });
    if (hasErrors(errors)) {
      const ordered = Object.fromEntries(FIELD_ORDER.filter((f) => errors[f]).map((f) => [f, errors[f] as string]));
      throw new DataError('validation', fieldErrorsMessage(errors), ordered);
    }
    return clean;
  }

  async saveArticle(id: string | null, draft: ArticleDraft, actor: Actor): Promise<Article> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = id ? this.findArticle(id) : null;
    const status = existing?.status ?? 'draft';
    // Saving a published article must keep it publishable.
    const clean = this.prepare(draft, status === 'published' ? 'publish' : 'draft', id);
    const now = new Date().toISOString();
    const article: Article = existing
      ? { ...existing, ...clean, updatedAt: now, updatedBy: actor.name }
      : {
          ...clean,
          id: createId('art'),
          status: 'draft',
          createdAt: now,
          updatedAt: now,
          firstPublishedAt: null,
          updatedBy: actor.name,
        };
    let articles = existing ? data.articles.map((a) => (a.id === article.id ? article : a)) : [article, ...data.articles];
    if (article.status === 'published' && article.featured) articles = this.onlyFeatured(articles, article.id);
    this.commit({ ...data, articles }, actor, {
      action: existing ? 'saved changes to' : 'created draft',
      subjectType: 'article',
      subjectLabel: article.title,
      articleId: article.id,
    });
    return article;
  }

  /** Only one published article may be featured. */
  private onlyFeatured(articles: Article[], featuredId: string): Article[] {
    return articles.map((a) => (a.id !== featuredId && a.status === 'published' && a.featured ? { ...a, featured: false } : a));
  }

  async publishArticle(id: string | null, draft: ArticleDraft, actor: Actor): Promise<Article> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = id ? this.findArticle(id) : null;
    const clean = this.prepare(draft, 'publish', id);
    const now = new Date().toISOString();
    const wasPublished = existing?.status === 'published';
    const article: Article = {
      ...(existing ?? { id: createId('art'), createdAt: now }),
      ...clean,
      status: 'published',
      updatedAt: now,
      updatedBy: actor.name,
      firstPublishedAt: existing?.firstPublishedAt ?? now,
    } as Article;
    let articles = existing ? data.articles.map((a) => (a.id === article.id ? article : a)) : [article, ...data.articles];
    if (article.featured) articles = this.onlyFeatured(articles, article.id);
    this.commit({ ...data, articles }, actor, {
      action: wasPublished ? 'updated published article' : 'published',
      subjectType: 'article',
      subjectLabel: article.title,
      articleId: article.id,
    });
    return article;
  }

  async unpublishArticle(id: string, actor: Actor): Promise<Article> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = this.findArticle(id);
    if (existing.status !== 'published') throw new DataError('conflict', 'Only published articles can be unpublished.');
    const article: Article = { ...existing, status: 'draft', updatedAt: new Date().toISOString(), updatedBy: actor.name };
    this.commit({ ...data, articles: data.articles.map((a) => (a.id === id ? article : a)) }, actor, {
      action: 'unpublished',
      subjectType: 'article',
      subjectLabel: article.title,
      articleId: id,
    });
    return article;
  }

  async archiveArticles(ids: string[], actor: Actor): Promise<number> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const targets = new Set(ids);
    const now = new Date().toISOString();
    let count = 0;
    let label = '';
    const articles = data.articles.map((a) => {
      if (!targets.has(a.id) || a.status === 'archived') return a;
      count += 1;
      label = a.title;
      return { ...a, status: 'archived' as const, featured: false, updatedAt: now, updatedBy: actor.name };
    });
    if (count === 0) return 0;
    this.commit({ ...data, articles }, actor, {
      action: 'archived',
      subjectType: 'article',
      subjectLabel: count === 1 ? label : `${count} articles`,
      articleId: count === 1 ? ids.find((i) => articles.some((a) => a.id === i)) : undefined,
    });
    return count;
  }

  async restoreArticle(id: string, actor: Actor): Promise<Article> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = this.findArticle(id);
    if (existing.status !== 'archived') throw new DataError('conflict', 'Only archived articles can be restored.');
    const article: Article = { ...existing, status: 'draft', updatedAt: new Date().toISOString(), updatedBy: actor.name };
    this.commit({ ...data, articles: data.articles.map((a) => (a.id === id ? article : a)) }, actor, {
      action: 'restored to drafts',
      subjectType: 'article',
      subjectLabel: article.title,
      articleId: id,
    });
    return article;
  }

  async duplicateArticle(id: string, actor: Actor): Promise<Article> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const source = this.findArticle(id);
    const now = new Date().toISOString();
    const title = `Copy of ${source.title}`.slice(0, LIMITS.title);
    const copy: Article = {
      ...structuredClone(source),
      id: createId('art'),
      status: 'draft',
      title,
      slug: uniqueSlug(`${source.slug}-copy`, data.articles.map((a) => a.slug)),
      featured: false,
      publishedOn: null,
      createdAt: now,
      updatedAt: now,
      firstPublishedAt: null,
      updatedBy: actor.name,
      sample: false,
    };
    this.commit({ ...data, articles: [copy, ...data.articles] }, actor, {
      action: 'duplicated as draft',
      subjectType: 'article',
      subjectLabel: source.title,
      articleId: copy.id,
    });
    return copy;
  }

  async deleteArticle(id: string, actor: Actor): Promise<void> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const article = this.findArticle(id);
    this.commit(
      {
        ...data,
        articles: data.articles.filter((a) => a.id !== id),
        // Activity rows keep their wording but no longer link to the deleted article.
        activity: data.activity.map((e) => (e.articleId === id ? { ...e, articleId: undefined } : e)),
      },
      actor,
      { action: 'deleted', subjectType: 'article', subjectLabel: article.title },
    );
  }

  // ---------- Categories ----------

  private checkCategory(input: CategoryInput, selfId: string | null): CategoryInput {
    const name = input.name.trim().replace(/\s+/g, ' ');
    const description = input.description.trim();
    const fieldErrors: Record<string, string> = {};
    if (!name) fieldErrors.name = 'Enter a category name.';
    else if (name.length > LIMITS.categoryName) fieldErrors.name = `Keep the name under ${LIMITS.categoryName} characters.`;
    else if (name.toLowerCase() === 'uncategorized') fieldErrors.name = '“Uncategorized” is reserved for articles without a category.';
    else {
      const clash = this.data().categories.find((c) => c.id !== selfId && c.name.toLowerCase() === name.toLowerCase());
      if (clash) fieldErrors.name = `A category called “${clash.name}” already exists.`;
    }
    if (description.length > LIMITS.categoryDescription) {
      fieldErrors.description = `Keep the description under ${LIMITS.categoryDescription} characters.`;
    }
    if (Object.keys(fieldErrors).length) throw new DataError('validation', 'Check the category details.', fieldErrors);
    return { name, description };
  }

  async createCategory(input: CategoryInput, actor: Actor): Promise<Category> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const clean = this.checkCategory(input, null);
    const category: Category = {
      id: createId('cat'),
      ...clean,
      slug: uniqueSlug(slugify(clean.name), data.categories.map((c) => c.slug)),
    };
    this.commit({ ...data, categories: [...data.categories, category] }, actor, {
      action: 'added category',
      subjectType: 'category',
      subjectLabel: category.name,
    });
    return category;
  }

  async updateCategory(id: string, input: CategoryInput, actor: Actor): Promise<Category> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = data.categories.find((c) => c.id === id);
    if (!existing) throw new DataError('not-found', 'This category no longer exists.');
    const clean = this.checkCategory(input, id);
    const renamed = clean.name !== existing.name;
    const category: Category = {
      ...existing,
      ...clean,
      slug: renamed
        ? uniqueSlug(slugify(clean.name), data.categories.filter((c) => c.id !== id).map((c) => c.slug))
        : existing.slug,
    };
    // Articles reference the category by ID, so every associated article shows the new name immediately.
    this.commit({ ...data, categories: data.categories.map((c) => (c.id === id ? category : c)) }, actor, {
      action: renamed ? `renamed category “${existing.name}” to` : 'edited category',
      subjectType: 'category',
      subjectLabel: category.name,
    });
    return category;
  }

  async deleteCategory(id: string, actor: Actor): Promise<number> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = data.categories.find((c) => c.id === id);
    if (!existing) throw new DataError('not-found', 'This category no longer exists.');
    let moved = 0;
    const articles = data.articles.map((a) => {
      if (a.categoryId !== id) return a;
      moved += 1;
      return { ...a, categoryId: null };
    });
    this.commit({ ...data, categories: data.categories.filter((c) => c.id !== id), articles }, actor, {
      action: 'deleted category',
      subjectType: 'category',
      subjectLabel: existing.name,
    });
    return moved;
  }

  // ---------- Media ----------

  async addMedia(upload: MediaUpload, actor: Actor): Promise<MediaItem> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const item: MediaItem = {
      id: createId('media'),
      ...upload,
      name: upload.name.trim() || 'Untitled image',
      alt: upload.alt.trim(),
      credit: upload.credit.trim(),
      illustrative: false,
      source: 'upload',
      uploadedAt: new Date().toISOString(),
    };
    this.commit({ ...data, media: [item, ...data.media] }, actor, {
      action: 'uploaded image',
      subjectType: 'media',
      subjectLabel: item.name,
    });
    return item;
  }

  async updateMedia(id: string, edit: { name: string; alt: string; credit: string }, actor: Actor): Promise<MediaItem> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = data.media.find((m) => m.id === id);
    if (!existing) throw new DataError('not-found', 'This image no longer exists.');
    const fieldErrors: Record<string, string> = {};
    if (!edit.name.trim()) fieldErrors.name = 'Enter a name.';
    else if (edit.name.trim().length > 120) fieldErrors.name = 'Keep the name under 120 characters.';
    if (edit.alt.trim().length > LIMITS.coverAlt) fieldErrors.alt = `Keep the description under ${LIMITS.coverAlt} characters.`;
    if (edit.credit.trim().length > LIMITS.credit) fieldErrors.credit = `Keep the credit under ${LIMITS.credit} characters.`;
    if (Object.keys(fieldErrors).length) throw new DataError('validation', 'Check the image details.', fieldErrors);
    const item: MediaItem = { ...existing, name: edit.name.trim(), alt: edit.alt.trim(), credit: edit.credit.trim() };
    this.commit({ ...data, media: data.media.map((m) => (m.id === id ? item : m)) }, actor, {
      action: 'edited image details for',
      subjectType: 'media',
      subjectLabel: item.name,
    });
    return item;
  }

  async deleteMedia(id: string, actor: Actor): Promise<void> {
    await wait();
    this.requireRole(actor, 'content.manage');
    const data = this.data();
    const existing = data.media.find((m) => m.id === id);
    if (!existing) throw new DataError('not-found', 'This image no longer exists.');
    const users = data.articles.filter((a) => mediaIdsUsedBy(a).includes(id));
    if (users.length) {
      throw new DataError(
        'conflict',
        `This image is used by ${users.length === 1 ? '1 article' : `${users.length} articles`} (${users
          .map((a) => `“${a.title}”`)
          .join(', ')}). Replace it there before deleting.`,
      );
    }
    this.commit({ ...data, media: data.media.filter((m) => m.id !== id) }, actor, {
      action: 'deleted image',
      subjectType: 'media',
      subjectLabel: existing.name,
    });
  }

  // ---------- People ----------

  private checkPerson(input: PersonInput, selfId: string | null): PersonInput {
    const name = input.name.trim();
    const email = normaliseEmail(input.email);
    const fieldErrors: Record<string, string> = {};
    if (!name) fieldErrors.name = 'Enter a name.';
    else if (name.length > 80) fieldErrors.name = 'Keep the name under 80 characters.';
    if (!email) fieldErrors.email = 'Enter an email address.';
    else if (!EMAIL_PATTERN.test(email)) fieldErrors.email = 'Enter an email address like name@example.com.';
    else if (this.data().people.some((p) => p.id !== selfId && normaliseEmail(p.email) === email)) {
      fieldErrors.email = 'Someone on the team already uses this email address.';
    }
    if (Object.keys(fieldErrors).length) throw new DataError('validation', 'Check the account details.', fieldErrors);
    return { ...input, name, email };
  }

  async createInvitationDraft(input: PersonInput, actor: Actor): Promise<Person> {
    await wait();
    this.requireRole(actor, 'team.manage');
    const data = this.data();
    const clean = this.checkPerson(input, null);
    const person: Person = {
      id: createId('person'),
      name: clean.name,
      email: clean.email,
      role: clean.role,
      status: 'invitation-draft',
      createdAt: new Date().toISOString(),
    };
    this.commit({ ...data, people: [...data.people, person] }, actor, {
      action: 'prepared an invitation draft for',
      subjectType: 'person',
      subjectLabel: person.name,
    });
    return person;
  }

  private activeAdmins(people: Person[]): Person[] {
    return people.filter((p) => p.role === 'administrator' && p.status === 'active');
  }

  async updatePerson(id: string, input: PersonInput, actor: Actor): Promise<Person> {
    await wait();
    this.requireRole(actor, 'team.manage');
    const data = this.data();
    const existing = data.people.find((p) => p.id === id);
    if (!existing) throw new DataError('not-found', 'This account no longer exists.');
    const clean = this.checkPerson(input, id);
    const person: Person = { ...existing, name: clean.name, email: clean.email, role: clean.role, status: clean.status ?? existing.status };
    if (id === actor.id && (person.role !== 'administrator' || person.status !== 'active')) {
      throw new DataError('conflict', 'You can’t change your own role or status. Ask another administrator.', {
        role: 'You can’t demote or deactivate the account you are signed in with.',
      });
    }
    const people = data.people.map((p) => (p.id === id ? person : p));
    if (this.activeAdmins(people).length === 0) {
      throw new DataError('conflict', 'The workspace needs at least one active administrator.');
    }
    this.commit({ ...data, people }, actor, { action: 'edited account', subjectType: 'person', subjectLabel: person.name });
    return person;
  }

  async removePerson(id: string, actor: Actor): Promise<void> {
    await wait();
    this.requireRole(actor, 'team.manage');
    const data = this.data();
    const existing = data.people.find((p) => p.id === id);
    if (!existing) throw new DataError('not-found', 'This account no longer exists.');
    if (id === actor.id) throw new DataError('conflict', 'You can’t remove the account you are signed in with.');
    const people = data.people.filter((p) => p.id !== id);
    if (this.activeAdmins(people).length === 0) {
      throw new DataError('conflict', 'The workspace needs at least one active administrator.');
    }
    this.commit({ ...data, people }, actor, { action: 'removed account', subjectType: 'person', subjectLabel: existing.name });
  }

  // ---------- Settings ----------

  async updateSettings(settings: WorkspaceSettings, actor: Actor): Promise<WorkspaceSettings> {
    await wait();
    this.requireRole(actor, 'settings.manage');
    const data = this.data();
    const clean: WorkspaceSettings = {
      blogName: settings.blogName.trim(),
      blogIntroduction: settings.blogIntroduction.trim(),
      defaultAuthor: settings.defaultAuthor.trim(),
    };
    const fieldErrors: Record<string, string> = {};
    if (!clean.blogName) fieldErrors.blogName = 'Enter the blog name.';
    else if (clean.blogName.length > SETTINGS_LIMITS.blogName) fieldErrors.blogName = `Keep it under ${SETTINGS_LIMITS.blogName} characters.`;
    if (clean.blogIntroduction.length > SETTINGS_LIMITS.blogIntroduction) {
      fieldErrors.blogIntroduction = `Keep it under ${SETTINGS_LIMITS.blogIntroduction} characters.`;
    }
    if (!clean.defaultAuthor) fieldErrors.defaultAuthor = 'Enter a default author.';
    else if (clean.defaultAuthor.length > SETTINGS_LIMITS.defaultAuthor) {
      fieldErrors.defaultAuthor = `Keep it under ${SETTINGS_LIMITS.defaultAuthor} characters.`;
    }
    if (Object.keys(fieldErrors).length) throw new DataError('validation', 'Check the blog settings.', fieldErrors);
    this.commit({ ...data, settings: clean }, actor, { action: 'updated blog settings', subjectType: 'settings', subjectLabel: clean.blogName });
    return clean;
  }

  async resetWorkspace(): Promise<void> {
    await wait();
    const store = this.requireStore();
    const data = createSampleWorkspace();
    store.remove(WORKSPACE_KEY);
    try {
      store.write(WORKSPACE_KEY, this.serialise(data));
    } catch {
      /* Storage still full of other sites' data: continue in memory. */
    }
    this.set({ status: 'ready', data, persistence: store.persistence });
  }
}

export function createLocalRepository(): AdminRepository {
  return new LocalRepository();
}
