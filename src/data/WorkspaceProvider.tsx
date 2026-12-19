'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createLocalRepository } from './localRepository';
import type { AdminRepository } from './repository';
import type { WorkspaceData, WorkspaceSnapshot } from './types';

/**
 * Provides the data-access layer to every screen. Phase 2: swap createLocalRepository() for the API-backed
 * repository; nothing else in the app needs to change.
 */
const RepositoryContext = createContext<AdminRepository | null>(null);

const SERVER_SNAPSHOT: WorkspaceSnapshot = { status: 'loading' };

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [repository] = useState(createLocalRepository);
  useEffect(() => {
    void repository.load();
  }, [repository]);
  return <RepositoryContext.Provider value={repository}>{children}</RepositoryContext.Provider>;
}

export function useRepository(): AdminRepository {
  const repository = useContext(RepositoryContext);
  if (!repository) throw new Error('useRepository must be used inside <WorkspaceProvider>.');
  return repository;
}

export function useWorkspace(): WorkspaceSnapshot {
  const repository = useRepository();
  return useSyncExternalStore(repository.subscribe, repository.getSnapshot, () => SERVER_SNAPSHOT);
}

/** For screens rendered inside the admin shell, which only renders them once the workspace is ready. */
export function useWorkspaceData(): WorkspaceData {
  const snapshot = useWorkspace();
  if (snapshot.status !== 'ready') throw new Error('Workspace data used before it was ready.');
  return snapshot.data;
}
