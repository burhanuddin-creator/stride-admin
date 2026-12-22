'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { APP, IS_DEMO } from '@/config/app';
import { ApiClient } from './apiClient';
import { ApiRepository } from './apiRepository';
import { createLocalRepository } from './localRepository';
import type { AdminRepository } from './repository';
import type { WorkspaceData, WorkspaceSnapshot } from './types';

/**
 * Provides the data-access layer to every screen.
 *  - API mode (default): ApiRepository over the Stride Laravel API. Data loads after sign-in (the session provider
 *    starts it), never from browser storage.
 *  - Demo mode (NEXT_PUBLIC_DEMO_MODE=true, local development and tests only): the Phase 1 browser repository.
 */
interface Backend {
  api: ApiClient;
  repository: ApiRepository;
}

interface ProviderValue {
  repository: AdminRepository;
  backend: Backend | null;
}

const RepositoryContext = createContext<ProviderValue | null>(null);

const SERVER_SNAPSHOT: WorkspaceSnapshot = { status: 'loading' };

function createProviderValue(): ProviderValue {
  if (IS_DEMO) return { repository: createLocalRepository(), backend: null };
  // A misconfigured build never sends requests: the session provider shows the configuration error instead.
  const api = new ApiClient(APP.apiBaseUrl || 'http://invalid.localhost');
  const repository = new ApiRepository(api);
  return { repository, backend: { api, repository } };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [value] = useState(createProviderValue);
  useEffect(() => {
    // The demo workspace loads at once; the API workspace waits for sign-in.
    if (!value.backend) void value.repository.load();
  }, [value]);
  return <RepositoryContext.Provider value={value}>{children}</RepositoryContext.Provider>;
}

function useProviderValue(): ProviderValue {
  const value = useContext(RepositoryContext);
  if (!value) throw new Error('useRepository must be used inside <WorkspaceProvider>.');
  return value;
}

export function useRepository(): AdminRepository {
  return useProviderValue().repository;
}

/** API mode only (null in demo mode): the HTTP client and repository, used by the session provider. */
export function useBackend(): Backend | null {
  return useProviderValue().backend;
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
