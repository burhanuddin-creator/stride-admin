import type { ActivityEntry } from '@/features/activity/model';
import type { Article, Category } from '@/features/blogs/model';
import type { MediaItem } from '@/features/media/model';
import type { Person, Role } from '@/features/people/model';
import type { WorkspaceSettings } from '@/features/settings/model';

/** Everything the demo workspace holds. Phase 2: each collection comes from its own Laravel endpoint. */
export interface WorkspaceData {
  version: 1;
  articles: Article[];
  categories: Category[];
  media: MediaItem[];
  people: Person[];
  settings: WorkspaceSettings;
  activity: ActivityEntry[];
}

/** Who is making a change (recorded in activity; permissions are UI-only in Phase 1). */
export interface Actor {
  id: string;
  name: string;
  role: Role;
}

/** browser/memory: the demo workspace. server: the Stride API (nothing is kept in the browser). */
export type PersistenceMode = 'browser' | 'memory' | 'server';

export interface Persistence {
  mode: PersistenceMode;
  /** Why changes are not being kept, when mode is 'memory'. */
  issue?: string;
}

export type WorkspaceSnapshot =
  | { status: 'loading' }
  | { status: 'ready'; data: WorkspaceData; persistence: Persistence }
  | { status: 'error'; message: string; recoverable: boolean };
