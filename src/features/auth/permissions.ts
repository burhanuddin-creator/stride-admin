import { IS_DEMO } from '@/config/app';
import type { Role } from '@/features/people/model';

/**
 * Interface permissions: they decide which controls are shown. They are not the security boundary — in API mode the
 * Stride server (Laravel) checks the same capabilities on every request (`can:` route middleware), and in demo mode
 * nothing is enforced at all.
 */
export type Capability = 'content.manage' | 'team.manage' | 'settings.manage' | 'workspace.reset';

const MATRIX: Record<Role, readonly Capability[]> = {
  administrator: ['content.manage', 'team.manage', 'settings.manage', 'workspace.reset'],
  editor: ['content.manage'],
};

export function can(role: Role | undefined, capability: Capability): boolean {
  // Resetting sample data exists only in the demo.
  if (capability === 'workspace.reset' && !IS_DEMO) return false;
  return !!role && MATRIX[role].includes(capability);
}
