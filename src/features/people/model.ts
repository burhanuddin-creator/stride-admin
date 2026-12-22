/**
 * Team model. In the app, roles only shape the interface. In API mode the Stride server (Laravel) authenticates every
 * person and enforces every permission; in demo mode nothing is enforced.
 */
export type Role = 'administrator' | 'editor';
/** invitation-draft: demo only (no email). invited: API — a single-use invitation link was issued. */
export type PersonStatus = 'active' | 'invitation-draft' | 'invited' | 'inactive';

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: PersonStatus;
  createdAt: string;
}

export const ROLE_LABELS: Record<Role, string> = {
  administrator: 'Administrator',
  editor: 'Client editor',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  administrator: 'All content controls, team management and workspace settings.',
  editor: 'Articles, categories and media. No team management or workspace settings.',
};

export const STATUS_LABELS: Record<PersonStatus, string> = {
  active: 'Active',
  'invitation-draft': 'Invitation draft',
  invited: 'Invited',
  inactive: 'Inactive',
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
