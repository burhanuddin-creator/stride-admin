'use client';

import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { ROLE_LABELS } from '@/features/people/model';
import { can, type Capability } from './permissions';
import { useCurrentUser } from './SessionProvider';

/** Hides a screen from roles without the capability. Interface only — Phase 2 enforces this in Laravel. */
export function RequireCapability({ capability, children, fallbackTitle }: { capability: Capability; children: ReactNode; fallbackTitle: string }) {
  const { person } = useCurrentUser();
  if (can(person.role, capability)) return <>{children}</>;
  return (
    <>
      <h1 id="page-title" tabIndex={-1} style={{ marginBottom: 'var(--space-5)' }}>
        {fallbackTitle}
      </h1>
      <EmptyState
        icon={<ShieldAlert aria-hidden="true" />}
        title="Administrators only"
        actions={<ButtonLink href="/overview">Go to the overview</ButtonLink>}
      >
        You’re signed in as a {ROLE_LABELS[person.role].toLowerCase()}. This area is available to administrators.
      </EmptyState>
    </>
  );
}
