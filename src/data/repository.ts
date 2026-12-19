import type { Article, ArticleDraft, Category } from '@/features/blogs/model';
import type { MediaEdit, MediaItem } from '@/features/media/model';
import type { Person, PersonStatus, Role } from '@/features/people/model';
import type { WorkspaceSettings } from '@/features/settings/model';
import type { Actor, WorkspaceSnapshot } from './types';

/**
 * The single data-access contract the screens use. Phase 1 implements it with browser storage
 * (src/data/localRepository.ts). Phase 2 replaces that implementation with Laravel API calls
 * (see docs/PHASE_2_HANDOFF.md); screens do not change.
 *
 * Every mutation is async and rejects with a DataError (src/data/errors.ts) on failure, leaving data unchanged.
 */
export interface CategoryInput {
  name: string;
  description: string;
}

export interface MediaUpload {
  name: string;
  src: string;
  alt: string;
  credit: string;
  width: number;
  height: number;
  mimeType: MediaItem['mimeType'];
  sizeBytes: number;
}

export interface PersonInput {
  name: string;
  email: string;
  role: Role;
  status?: PersonStatus;
}

export interface AdminRepository {
  // ---- Reading (Phase 2: query hooks over GET endpoints) ----
  getSnapshot(): WorkspaceSnapshot;
  subscribe(listener: () => void): () => void;
  load(): Promise<void>;

  // ---- Articles ----
  /** Create (id null) or update an article, keeping its status. Drafts may be incomplete. */
  saveArticle(id: string | null, draft: ArticleDraft, actor: Actor): Promise<Article>;
  /** Validate every publishing field, then publish (or update the published version). */
  publishArticle(id: string | null, draft: ArticleDraft, actor: Actor): Promise<Article>;
  unpublishArticle(id: string, actor: Actor): Promise<Article>;
  archiveArticles(ids: string[], actor: Actor): Promise<number>;
  /** Archived → draft. */
  restoreArticle(id: string, actor: Actor): Promise<Article>;
  duplicateArticle(id: string, actor: Actor): Promise<Article>;
  deleteArticle(id: string, actor: Actor): Promise<void>;

  // ---- Categories ----
  createCategory(input: CategoryInput, actor: Actor): Promise<Category>;
  updateCategory(id: string, input: CategoryInput, actor: Actor): Promise<Category>;
  /** Articles in the category are kept and become Uncategorized. */
  deleteCategory(id: string, actor: Actor): Promise<number>;

  // ---- Media ----
  addMedia(upload: MediaUpload, actor: Actor): Promise<MediaItem>;
  updateMedia(id: string, edit: MediaEdit, actor: Actor): Promise<MediaItem>;
  /** Rejects with 'conflict' while any article uses the image. */
  deleteMedia(id: string, actor: Actor): Promise<void>;

  // ---- People (administrators only) ----
  /** Records an invitation draft. No email is sent in Phase 1. */
  createInvitationDraft(input: PersonInput, actor: Actor): Promise<Person>;
  updatePerson(id: string, input: PersonInput, actor: Actor): Promise<Person>;
  removePerson(id: string, actor: Actor): Promise<void>;

  // ---- Settings ----
  updateSettings(settings: WorkspaceSettings, actor: Actor): Promise<WorkspaceSettings>;
  /** Demo only: discard local changes and restore the sample workspace. */
  resetWorkspace(): Promise<void>;
  /** Approximate browser storage used by the demo (bytes). */
  storageUsage(): number;
}
