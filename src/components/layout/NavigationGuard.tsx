'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

/**
 * Warns before leaving a screen with unsaved changes:
 * - in-app links (sidebar, breadcrumbs, any <a>) are intercepted and confirmed in a dialog;
 * - app actions that navigate (sign out) call confirmNavigation();
 * - closing or reloading the tab triggers the browser's own "Leave site?" prompt.
 * Limitation: the browser Back button inside the app is not intercepted (Next.js has no route-blocking API).
 */
interface GuardContextValue {
  setUnsaved(unsaved: boolean): void;
  confirmNavigation(proceed: () => void): void;
}

const GuardContext = createContext<GuardContextValue | null>(null);

export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [unsaved, setUnsaved] = useState(false);
  const unsavedRef = useRef(false);
  const [pending, setPending] = useState<(() => void) | null>(null);

  useEffect(() => {
    unsavedRef.current = unsaved;
  }, [unsaved]);

  const confirmNavigation = useCallback((proceed: () => void) => {
    if (unsavedRef.current) setPending(() => proceed);
    else proceed();
  }, []);

  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Required by some browsers to show the prompt.
      event.returnValue = '';
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setPending(() => () => router.push(`${url.pathname}${url.search}${url.hash}`));
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [unsaved, router]);

  const value = useMemo(() => ({ setUnsaved, confirmNavigation }), [confirmNavigation]);

  return (
    <GuardContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title="Leave without saving?"
        confirmLabel="Leave and discard changes"
        cancelLabel="Stay on this page"
        tone="danger"
        onClose={() => setPending(null)}
        onConfirm={() => {
          const proceed = pending;
          unsavedRef.current = false;
          setUnsaved(false);
          setPending(null);
          proceed?.();
        }}
      >
        <p>You have changes that haven’t been saved. If you leave now, they will be lost.</p>
      </ConfirmDialog>
    </GuardContext.Provider>
  );
}

export function useNavigationGuard(): GuardContextValue {
  const value = useContext(GuardContext);
  if (!value) throw new Error('useNavigationGuard must be used inside <NavigationGuardProvider>.');
  return value;
}

/** Registers a screen's unsaved state with the guard while mounted. */
export function useUnsavedChanges(unsaved: boolean) {
  const { setUnsaved } = useNavigationGuard();
  useEffect(() => {
    setUnsaved(unsaved);
  }, [unsaved, setUnsaved]);
  useEffect(() => () => setUnsaved(false), [setUnsaved]);
}
