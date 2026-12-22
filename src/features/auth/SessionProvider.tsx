'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APP, IS_DEMO } from '@/config/app';
import { DataError } from '@/data/errors';
import { STORAGE_PREFIX } from '@/data/localRepository';
import type { Actor } from '@/data/types';
import { useBackend, useWorkspace } from '@/data/WorkspaceProvider';
import type { Person, Role } from '@/features/people/model';

/**
 * Who is signed in.
 *
 *  - API mode: the Stride server decides. The session is an HttpOnly cookie on the API host; this provider asks
 *    GET /me at startup, signs in with POST /login and out with POST /logout. When the server says the session has
 *    ended (401) while someone is working, `expired` becomes true and the admin shell asks them to sign in again in a
 *    dialog, without leaving the page — unsaved text stays in the editor.
 *  - Demo mode: the Phase 1 simulation (remembers which sample account was chosen; nothing here is security).
 */
const SESSION_KEY = `${STORAGE_PREFIX}session:v1`;

export type SessionState =
  | { status: 'loading' }
  /** explicit: the person chose Sign out (no return-to-page redirect). */
  | { status: 'signed-out'; explicit?: boolean }
  | { status: 'signed-in'; person: Person; actor: Actor }
  /** API mode: the server could not be asked (offline, misconfigured). */
  | { status: 'unavailable'; message: string; retryable: boolean };

/** Shape of GET /me, POST /login and POST /invitations/accept (`data`). */
export type Me = Omit<Person, 'status'> & { status: 'active' | 'invited' | 'inactive'; capabilities: string[] };

interface SessionContextValue {
  session: SessionState;
  /** API mode: the session ended while signed in; the shell shows a sign-in dialog over the current page. */
  expired: boolean;
  /** Demo only. Returns an error message when no active sample account has the role. */
  signInAsDemo(role: Role): string | null;
  /** API only. Rejects with a DataError (validation → wrong email or password, rate-limited, network…). */
  signIn(email: string, password: string): Promise<void>;
  /** API only: the server already signed the person in (accepted invitation). */
  acceptSignedIn(me: Me, csrfToken: string): void;
  signOut(): Promise<void>;
  retry(): void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function toPerson(me: Me): Person {
  const { capabilities: _capabilities, ...person } = me;
  return { ...person, status: person.status === 'inactive' ? 'inactive' : person.status === 'invited' ? 'invited' : 'active' };
}

// ---------------------------------------------------------------- API mode

function ApiSessionProvider({ children }: { children: ReactNode }) {
  const backend = useBackend()!;
  const [session, setSession] = useState<SessionState>(() =>
    APP.mode === 'misconfigured'
      ? {
          status: 'unavailable',
          retryable: false,
          message:
            'This admin build has no server address. Set NEXT_PUBLIC_API_BASE_URL (for example https://api.stridephysical.com) and rebuild. Sample data is never used instead.',
        }
      : { status: 'loading' },
  );
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const begin = useCallback(
    (me: Me) => {
      const person = toPerson(me);
      setExpired(false);
      setSession({ status: 'signed-in', person, actor: { id: person.id, name: person.name, role: person.role } });
      void backend.repository.start({ id: me.id, capabilities: me.capabilities, person });
    },
    [backend],
  );

  // Who am I? (once at startup, and on Retry)
  useEffect(() => {
    if (APP.mode === 'misconfigured') return;
    let cancelled = false;
    backend.api
      .get<{ data: Me }>('/me', { quietUnauthenticated: true })
      .then(({ data }) => {
        if (!cancelled) begin(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof DataError && error.code === 'unauthenticated') setSession({ status: 'signed-out' });
        else
          setSession({
            status: 'unavailable',
            retryable: true,
            message: error instanceof DataError ? error.message : 'The Stride server couldn’t be reached.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [backend, begin, attempt]);

  // A 401 from any request while signed in: keep the page, ask to sign in again.
  const statusRef = useRef(session.status);
  useEffect(() => {
    statusRef.current = session.status;
  }, [session.status]);
  useEffect(
    () =>
      backend.api.onSessionEnded(() => {
        if (statusRef.current === 'signed-in') setExpired(true);
      }),
    [backend],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await backend.api.post<{ data: Me; csrfToken: string }>('/login', {
        json: { email, password },
        quietUnauthenticated: true,
      });
      backend.api.setCsrfToken(result.csrfToken);
      begin(result.data);
    },
    [backend, begin],
  );

  const acceptSignedIn = useCallback(
    (me: Me, csrfToken: string) => {
      backend.api.setCsrfToken(csrfToken);
      begin(me);
    },
    [backend, begin],
  );

  const signOut = useCallback(async () => {
    try {
      await backend.api.post('/logout', { quietUnauthenticated: true });
    } catch {
      /* Already signed out on the server, or offline: the local state is cleared either way. */
    }
    backend.api.setCsrfToken(null);
    backend.repository.stop();
    setExpired(false);
    setSession({ status: 'signed-out', explicit: true });
  }, [backend]);

  const retry = useCallback(() => {
    setSession({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  const signInAsDemo = useCallback(() => 'Demo accounts aren’t available here. Sign in with your Stride account.', []);

  const value = useMemo(
    () => ({ session, expired, signInAsDemo, signIn, acceptSignedIn, signOut, retry }),
    [session, expired, signInAsDemo, signIn, acceptSignedIn, signOut, retry],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

// ---------------------------------------------------------------- demo mode (Phase 1 simulation)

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

const notInDemo = () => Promise.reject(new DataError('forbidden', 'Real sign-in isn’t available in the demo.'));

function DemoSessionProvider({ children }: { children: ReactNode }) {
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

  const signOut = useCallback(async () => {
    writeStoredId(null);
    setExplicitSignOut(true);
    setPersonId(null);
  }, []);

  const value = useMemo(
    () => ({ session, expired: false, signInAsDemo, signIn: notInDemo, acceptSignedIn: () => undefined, signOut, retry: () => undefined }),
    [session, signInAsDemo, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

// ---------------------------------------------------------------- public API

export function SessionProvider({ children }: { children: ReactNode }) {
  return IS_DEMO ? <DemoSessionProvider>{children}</DemoSessionProvider> : <ApiSessionProvider>{children}</ApiSessionProvider>;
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
