export interface WorkspaceSettings {
  blogName: string;
  blogIntroduction: string;
  defaultAuthor: string;
}

export const SETTINGS_LIMITS = { blogName: 80, blogIntroduction: 400, defaultAuthor: 80 } as const;
