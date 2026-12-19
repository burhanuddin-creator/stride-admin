/** Local content activity recorded by this browser's demo workspace (not analytics). */
export interface ActivityEntry {
  id: string;
  at: string;
  actorName: string;
  /** Short past-tense verb phrase, e.g. "published", "archived". */
  action: string;
  subjectType: 'article' | 'category' | 'media' | 'person' | 'settings' | 'workspace';
  subjectLabel: string;
  /** Article ID when the subject is an article that still exists. */
  articleId?: string;
}

export const ACTIVITY_LIMIT = 40;
