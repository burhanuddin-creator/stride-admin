'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useWorkspace } from '@/data/WorkspaceProvider';
import { STORAGE_PREFIX } from '@/data/localRepository';
import type { Actor } from '@/data/types';
import type { Person, Role } from '@/features/people/model';

/**
 * SIMULATED sign-in for the Phase 1 demonstration. It remembers which sample account was chosen; there are no
 * passwords, tokens or cookies, and nothing here is security. Phase 2: Laravel authenticates (session cookie or
 * token) and this provider reads the signed-in user from the API instead.
 */
const SESSION_KEY = `${STORAGE_PREFIX}session:v1`;

export type SessionState =
  | { status: 'loading' }
  /** explicit: the person chose Sign out (no return-to-page redirect). */
  | { status: 'signed-out'; explicit?: boolean }
  | { status: 'signed-in'; person: Person; actor: Actor };

interface SessionContextValue {
  session: SessionState;
  /** Returns an error message when no active sample account has the role. */
  signInAsDemo(role: Role): string | null;
  signOut(): void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function readStoredId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeStoredId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(SESSION_KEY, id);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* Storage blocked: the session lasts for this tab only. */
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const workspace = useWorkspace();
  const [personId, setPersonId] = useState<string | null | undefined>(undefined);
  const [explicitSignOut, setExplicitSignOut] = useState(false);

  useEffect(() => {
    // Read after hydration (the server has no session). Also follow sign-in/out in other tabs.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync with browser storage
    setPersonId(readStoredId());
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY) setPersonId(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const session = useMemo<SessionState>(() => {
    if (personId === undefined || workspace.status === 'loading') return { status: 'loading' };
    if (!personId || workspace.status !== 'ready') return { status: 'signed-out', explicit: explicitSignOut };
    const person = workspace.data.people.find((p) => p.id === personId && p.status === 'active');
    if (!person) return { status: 'signed-out', explicit: explicitSignOut };
    return { status: 'signed-in', person, actor: { id: person.id, name: person.name, role: person.role } };
  }, [personId, workspace, explicitSignOut]);

  const signInAsDemo = useCallback(
    (role: Role): string | null => {
      if (workspace.status !== 'ready') return 'The demo workspace is still loading. Try again in a moment.';
      const person = workspace.data.people.find((p) => p.role === role && p.status === 'active');
      if (!person) {
        return role === 'editor'
          ? 'There is no active client editor account in this demo workspace. Sign in as the administrator and add one in People & access, or reset the demo workspace.'
          : 'There is no active administrator account in this demo workspace. Reset the demo workspace to restore it.';
      }
      writeStoredId(person.id);
      setExplicitSignOut(false);
      setPersonId(person.id);
      return null;
    },
    [workspace],
  );

  const signOut = useCallback(() => {
    writeStoredId(null);
    setExplicitSignOut(true);
    setPersonId(null);
  }, []);

  const value = useMemo(() => ({ session, signInAsDemo, signOut }), [session, signInAsDemo, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>.');
  return value;
}

/** The signed-in account; only valid inside the admin shell (which requires a session). */
export function useCurrentUser(): { person: Person; actor: Actor } {
  const { session } = useSession();
  if (session.status !== 'signed-in') throw new Error('useCurrentUser used without a signed-in session.');
  return { person: session.person, actor: session.actor };
}
