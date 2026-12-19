/**
 * Team model. Roles here only shape the interface; they are NOT security enforcement.
 * Phase 2: Laravel authenticates users and enforces every permission server-side.
 */
export type Role = 'administrator' | 'editor';
export type PersonStatus = 'active' | 'invitation-draft' | 'inactive';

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
  inactive: 'Inactive',
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
