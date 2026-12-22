/**
 * Blog content model. These shapes are the contract the Phase 2 Laravel API is expected to return
 * (see docs/PHASE_2_HANDOFF.md). Dates: publishedOn is a calendar date (YYYY-MM-DD); *At fields are ISO timestamps.
 */

export type ArticleKind = 'original' | 'external';
export type ArticleStatus = 'draft' | 'published' | 'archived';

export interface Article {
  id: string;
  kind: ArticleKind;
  status: ArticleStatus;
  title: string;
  slug: string;
  summary: string;
  /** null = Uncategorized. */
  categoryId: string | null;
  tags: string[];
  author: string;
  publishedOn: string | null;
  coverMediaId: string | null;
  coverAlt: string;
  coverCredit: string;
  featured: boolean;
  seoTitle: string;
  metaDescription: string;
  /** Original articles: sanitised rich-text HTML. Empty for external resources. */
  bodyHtml: string;
  /** External resources only. */
  externalPublisher: string;
  externalUrl: string;
  createdAt: string;
  updatedAt: string;
  firstPublishedAt: string | null;
  updatedBy: string;
  /** Sample records shipped with the demo workspace. */
  sample?: boolean;
  /** API mode: optimistic-concurrency version; sent back when saving so a newer change is never overwritten. */
  version?: number;
}

/** The editable part of an article (what the editor form holds). */
export type ArticleDraft = Pick<
  Article,
  | 'kind'
  | 'title'
  | 'slug'
  | 'summary'
  | 'categoryId'
  | 'tags'
  | 'author'
  | 'publishedOn'
  | 'coverMediaId'
  | 'coverAlt'
  | 'coverCredit'
  | 'featured'
  | 'seoTitle'
  | 'metaDescription'
  | 'bodyHtml'
  | 'externalPublisher'
  | 'externalUrl'
>;

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
};

export const KIND_LABELS: Record<ArticleKind, string> = {
  original: 'Original article',
  external: 'External resource',
};

export const UNCATEGORIZED_LABEL = 'Uncategorized';

export const LIMITS = {
  title: 120,
  summary: 280,
  seoTitle: 60,
  metaDescription: 160,
  coverAlt: 250,
  credit: 160,
  publisher: 120,
  tags: 10,
  tag: 40,
  categoryName: 60,
  categoryDescription: 240,
} as const;

export function emptyDraft(kind: ArticleKind, author: string): ArticleDraft {
  return {
    kind,
    title: '',
    slug: '',
    summary: '',
    categoryId: null,
    tags: [],
    author,
    publishedOn: null,
    coverMediaId: null,
    coverAlt: '',
    coverCredit: '',
    featured: false,
    seoTitle: '',
    metaDescription: '',
    bodyHtml: '',
    externalPublisher: '',
    externalUrl: '',
  };
}

export function draftOf(article: Article): ArticleDraft {
  return {
    kind: article.kind,
    title: article.title,
    slug: article.slug,
    summary: article.summary,
    categoryId: article.categoryId,
    tags: [...article.tags],
    author: article.author,
    publishedOn: article.publishedOn,
    coverMediaId: article.coverMediaId,
    coverAlt: article.coverAlt,
    coverCredit: article.coverCredit,
    featured: article.featured,
    seoTitle: article.seoTitle,
    metaDescription: article.metaDescription,
    bodyHtml: article.bodyHtml,
    externalPublisher: article.externalPublisher,
    externalUrl: article.externalUrl,
  };
}

export function categoryName(categories: Category[], id: string | null): string {
  if (!id) return UNCATEGORIZED_LABEL;
  return categories.find((c) => c.id === id)?.name ?? UNCATEGORIZED_LABEL;
}

/** Media IDs referenced by an article's cover and body images. */
export function mediaIdsUsedBy(article: Pick<Article, 'coverMediaId' | 'bodyHtml'>): string[] {
  const ids = new Set<string>();
  if (article.coverMediaId) ids.add(article.coverMediaId);
  for (const match of article.bodyHtml.matchAll(/data-media-id="([^"]+)"/g)) ids.add(match[1]);
  return [...ids];
}
