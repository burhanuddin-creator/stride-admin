import { FileText, FolderTree, Image as ImageIcon, LayoutDashboard, Newspaper, Settings, Users, type LucideIcon } from 'lucide-react';
import type { Capability } from '@/features/auth/permissions';

/**
 * Sidebar registry. A future module (for example "Services" or "Team bios") adds one entry here plus its route
 * folder under src/app/(admin) and its feature folder under src/features.
 */
export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Hidden unless the current role has this capability (UI only — not security). */
  capability?: Capability;
  /** Also active for these path prefixes. */
  match?: string[];
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

export const NAVIGATION: NavEntry[] = [
  { label: 'Overview', href: '/overview', icon: LayoutDashboard },
  {
    label: 'Blogs',
    icon: Newspaper,
    items: [
      { label: 'All articles', href: '/blogs/articles', icon: FileText, match: ['/blogs/articles'] },
      { label: 'Categories', href: '/blogs/categories', icon: FolderTree },
    ],
  },
  { label: 'Media library', href: '/media', icon: ImageIcon },
  { label: 'People & access', href: '/people', icon: Users, capability: 'team.manage' },
  { label: 'Settings', href: '/settings', icon: Settings },
];

export function isGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry;
}

export function isActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.href) return true;
  return (item.match ?? [item.href]).some((prefix) => pathname.startsWith(`${prefix}/`) || pathname === prefix);
}
