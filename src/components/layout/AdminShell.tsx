'use client';

import { ExternalLink, FlaskConical, LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { APP, IS_DEMO } from '@/config/app';
import { NAVIGATION, isActive, isGroup } from '@/config/navigation';
import { useRepository, useWorkspace } from '@/data/WorkspaceProvider';
import { can } from '@/features/auth/permissions';
import { SessionExpiredDialog } from '@/features/auth/components/SessionExpiredDialog';
import { useSession } from '@/features/auth/SessionProvider';
import { ROLE_LABELS, type Person } from '@/features/people/model';
import { NavigationGuardProvider, useNavigationGuard } from './NavigationGuard';
import styles from './AdminShell.module.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

function NavList({ person, pathname }: { person: Person; pathname: string }) {
  return (
    <ul className={styles.navList}>
      {NAVIGATION.map((entry) => {
        if (isGroup(entry)) {
          const Icon = entry.icon;
          return (
            <li key={entry.label}>
              <span className={styles.groupLabel} id={`nav-group-${entry.label}`}>
                <Icon aria-hidden="true" />
                {entry.label}
              </span>
              <ul className={styles.subList} aria-labelledby={`nav-group-${entry.label}`}>
                {entry.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={styles.navLink} aria-current={isActive(item, pathname) ? 'page' : undefined}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          );
        }
        if (entry.capability && !can(person.role, entry.capability)) return null;
        const Icon = entry.icon;
        return (
          <li key={entry.href}>
            <Link href={entry.href} className={styles.navLink} aria-current={isActive(entry, pathname) ? 'page' : undefined}>
              <Icon aria-hidden="true" />
              {entry.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function DemoPill() {
  return (
    <span className={styles.demoPill} title="Phase 1 UI demonstration: simulated sign-in, local sample data only">
      <FlaskConical aria-hidden="true" />
      <span>
        <span className={styles.demoPillText}>UI </span>demo
      </span>
    </span>
  );
}

function Shell({ person, children }: { person: Person; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, expired } = useSession();
  const { confirmNavigation } = useNavigationGuard();
  const workspace = useWorkspace();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstRender = useRef(true);

  // Mobile drawer: a modal <dialog> (focus stays inside, Escape closes, focus returns to the menu button).
  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    if (drawerOpen && !drawer.open) {
      drawer.showModal();
      drawer.querySelector<HTMLElement>('a[aria-current="page"], a')?.focus();
    } else if (!drawerOpen && drawer.open) {
      drawer.close();
      menuButtonRef.current?.focus();
    }
  }, [drawerOpen]);

  // Close the drawer on navigation, and move focus to the new page's heading (screen readers announce it).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- route change closes the drawer
    setDrawerOpen(false);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const id = window.setTimeout(() => document.getElementById('page-title')?.focus({ preventScroll: true }), 50);
    return () => window.clearTimeout(id);
  }, [pathname]);

  const requestSignOut = () => {
    confirmNavigation(() => {
      void signOut().then(() => router.replace('/login'));
    });
  };

  const persistence = workspace.status === 'ready' ? workspace.persistence : null;

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <aside className={styles.sidebar} aria-label="Admin">
        <div className={styles.brand}>
          <Link href="/overview">
            <img src="/brand/logo-lockup-light.webp" alt="Stride Physical Therapy — Admin overview" width={758} height={240} />
          </Link>
          <span className={styles.brandLabel}>Content admin</span>
        </div>
        <nav className={styles.navScroll} aria-label="Main">
          <NavList person={person} pathname={pathname} />
        </nav>
        <div className={styles.sidebarFooter}>
          <a href={APP.liveSiteUrl} target="_blank" rel="noopener noreferrer">
            View live website
            <ExternalLink aria-hidden="true" />
            <span className="visually-hidden">(opens in a new tab)</span>
          </a>
          <p>{IS_DEMO ? `${APP.phase}. Changes stay in this browser and never reach the live website.` : `${APP.phase}. Changes are saved to the Stride server.`}</p>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarStart}>
            <Button
              ref={menuButtonRef}
              className={styles.menuButton}
              variant="ghost"
              iconOnly
              icon={<Menu aria-hidden="true" />}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-navigation"
              onClick={() => setDrawerOpen(true)}
            />
            <Link href="/overview" className={styles.mobileLogo}>
              <img src="/brand/logo-lockup.webp" alt="Stride Physical Therapy — Admin overview" width={758} height={240} />
            </Link>
            {IS_DEMO && (
              <>
                <DemoPill />
                <span className={styles.demoNote}>Simulated sign-in · sample data saved in this browser only</span>
              </>
            )}
          </div>
          <div className={styles.topbarEnd}>
            <a className={styles.liveLink} href={APP.liveSiteUrl} target="_blank" rel="noopener noreferrer">
              Live website
              <ExternalLink aria-hidden="true" />
              <span className="visually-hidden">(opens in a new tab)</span>
            </a>
            <div className={styles.account} data-testid="current-account">
              <span className={styles.avatar} aria-hidden="true">
                {initials(person.name)}
              </span>
              <span className={styles.accountText}>
                <span className={styles.accountName}>{person.name}</span>
                <span className={styles.accountRole}>{ROLE_LABELS[person.role]}</span>
              </span>
              <Button size="sm" variant="ghost" icon={<LogOut aria-hidden="true" />} onClick={requestSignOut}>
                Sign out
              </Button>
            </div>
          </div>
        </header>

        <main id="main-content" className={styles.content} tabIndex={-1}>
          {persistence?.mode === 'memory' && (
            <Alert tone="warning" title="Changes won’t be kept" className={styles.notice}>
              {persistence.issue}
            </Alert>
          )}
          {children}
        </main>
      </div>

      {expired && <SessionExpiredDialog email={person.email} onSignOut={requestSignOut} />}

      <dialog
        ref={drawerRef}
        id="mobile-navigation"
        className={styles.drawer}
        aria-label="Navigation menu"
        onCancel={(event) => {
          event.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(event) => {
          if (event.target === drawerRef.current) setDrawerOpen(false);
        }}
      >
        <div className={styles.drawerHeader}>
          <img src="/brand/logo-lockup-light.webp" alt="Stride Physical Therapy" width={758} height={240} />
          <button type="button" className={styles.drawerClose} aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)}>
            <X aria-hidden="true" />
          </button>
        </div>
        <nav className={styles.navScroll} aria-label="Main (mobile)">
          <NavList person={person} pathname={pathname} />
        </nav>
        <div className={styles.sidebarFooter}>
          <div className={styles.drawerAccount}>
            <span className={styles.avatar} aria-hidden="true">
              {initials(person.name)}
            </span>
            <span className={styles.accountText}>
              <span className={styles.accountName}>{person.name}</span>
              <span className={styles.accountRole}>{ROLE_LABELS[person.role]}</span>
            </span>
          </div>
          <button type="button" className={styles.signOutDark} onClick={requestSignOut}>
            <LogOut aria-hidden="true" />
            Sign out
          </button>
          <a href={APP.liveSiteUrl} target="_blank" rel="noopener noreferrer">
            View live website
            <ExternalLink aria-hidden="true" />
            <span className="visually-hidden">(opens in a new tab)</span>
          </a>
          <p>{IS_DEMO ? `${APP.phase}. Sample data saved in this browser only.` : `${APP.phase}. Changes are saved to the Stride server.`}</p>
        </div>
      </dialog>
    </div>
  );
}

function GateCard({ children }: { children: ReactNode }) {
  return (
    <div className={styles.gate}>
      <div className={styles.gateCard}>
        <img src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
        {children}
      </div>
    </div>
  );
}

/** Gate: waits for the session and the workspace, then renders the admin layout. */
export function AdminShell({ children }: { children: ReactNode }) {
  const workspace = useWorkspace();
  const repository = useRepository();
  const { session, retry } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    // Demo: wait for the sample workspace (it holds the accounts). API: nothing loads before sign-in.
    if (session.status === 'signed-out' && (!IS_DEMO || workspace.status === 'ready')) {
      router.replace(session.explicit ? '/login' : `/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [session, workspace.status, router, pathname]);

  if (session.status === 'unavailable') {
    return (
      <GateCard>
        <ErrorState
          title="Stride Admin can’t connect to the server"
          actions={
            session.retryable ? (
              <Button variant="primary" onClick={retry}>
                Try again
              </Button>
            ) : undefined
          }
        >
          {session.message}
        </ErrorState>
      </GateCard>
    );
  }

  if (!IS_DEMO && session.status === 'signed-in' && workspace.status === 'error') {
    return (
      <GateCard>
        <ErrorState
          title="The content couldn’t be loaded"
          actions={
            <Button variant="primary" onClick={() => void repository.load()}>
              Try again
            </Button>
          }
        >
          {workspace.message}
        </ErrorState>
      </GateCard>
    );
  }

  if (IS_DEMO && workspace.status === 'error') {
    return (
      <div className={styles.gate}>
        <div className={styles.gateCard}>
          <img src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
          <ErrorState
            title="The demo workspace couldn’t be opened"
            actions={
              <Button variant="primary" onClick={() => setConfirmReset(true)}>
                Reset demo workspace
              </Button>
            }
          >
            {workspace.message} Resetting restores the sample content. Nothing on the live website is affected.
          </ErrorState>
          <ConfirmDialog
            open={confirmReset}
            title="Reset the demo workspace?"
            confirmLabel="Reset demo workspace"
            tone="danger"
            onClose={() => setConfirmReset(false)}
            onConfirm={() => repository.resetWorkspace()}
          >
            <p>Local demo changes in this browser will be replaced with the original sample content.</p>
          </ConfirmDialog>
        </div>
      </div>
    );
  }

  if (session.status !== 'signed-in' || workspace.status !== 'ready') {
    const label =
      session.status === 'signed-out' ? 'Redirecting to sign in…' : IS_DEMO ? 'Loading the demo workspace…' : 'Loading content…';
    return (
      <GateCard>
        <LoadingState label={label} lines={3} />
      </GateCard>
    );
  }

  return (
    <NavigationGuardProvider>
      <Shell person={session.person}>{children}</Shell>
    </NavigationGuardProvider>
  );
}
