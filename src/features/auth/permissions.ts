import type { Role } from '@/features/people/model';

/**
 * Interface permissions for the demo. They decide which controls are shown; they are NOT security.
 * Phase 2: Laravel policies enforce the same rules on every API request.
 */
export type Capability = 'content.manage' | 'team.manage' | 'settings.manage' | 'workspace.reset';

const MATRIX: Record<Role, readonly Capability[]> = {
  administrator: ['content.manage', 'team.manage', 'settings.manage', 'workspace.reset'],
  editor: ['content.manage'],
};

export function can(role: Role | undefined, capability: Capability): boolean {
  return !!role && MATRIX[role].includes(capability);
}
