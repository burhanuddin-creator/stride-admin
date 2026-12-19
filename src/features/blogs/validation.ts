import { isValidIsoDate, todayIsoDate } from '@/lib/dates';
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from '@/lib/slug';
import { checkPublicUrl } from '@/lib/url';
import type { MediaItem } from '@/features/media/model';
import { LIMITS, type Article, type ArticleDraft, type Category } from './model';

export type ArticleField =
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
  | 'seoTitle'
  | 'metaDescription'
  | 'bodyHtml'
  | 'externalPublisher'
  | 'externalUrl';

export type ArticleErrors = Partial<Record<ArticleField, string>>;

export interface ValidationContext {
  /** Every article in the workspace (slug uniqueness). */
  articles: Pick<Article, 'id' | 'slug' | 'title'>[];
  categories: Category[];
  media: Pick<MediaItem, 'id'>[];
  /** The article being edited (excluded from the uniqueness check); null for a new article. */
  selfId: string | null;
  /** Plain-text length of the body (computed by the caller, which has a DOM). */
  bodyTextLength: number;
  today?: string;
}

/** Field order used for the error summary and focusing the first invalid field. */
export const FIELD_ORDER: ArticleField[] = [
  'title',
  'slug',
  'externalPublisher',
  'externalUrl',
  'summary',
  'categoryId',
  'tags',
  'author',
  'publishedOn',
  'coverMediaId',
  'coverAlt',
  'coverCredit',
  'bodyHtml',
  'seoTitle',
  'metaDescription',
];

const VAGUE_ALT = /^(image|photo|picture|cover|img|graphic|untitled)(\s*\d*)?$|\.(jpe?g|png|webp|gif)$/i;

/**
 * Drafts may be incomplete: only a title is needed, and anything that *is* filled in must be well formed
 * (valid unique slug, valid URL, lengths). Publishing additionally requires every publishing field.
 */
export function validateArticle(draft: ArticleDraft, mode: 'draft' | 'publish', ctx: ValidationContext): ArticleErrors {
  const errors: ArticleErrors = {};
  const publish = mode === 'publish';
  const external = draft.kind === 'external';
  const today = ctx.today ?? todayIsoDate();

  // Title (always required so a draft can be found again).
  const title = draft.title.trim();
  if (!title) errors.title = 'Enter a title.';
  else if (title.length > LIMITS.title) errors.title = `Keep the title under ${LIMITS.title} characters.`;

  // Slug.
  const slug = draft.slug.trim();
  if (!slug) {
    if (publish) errors.slug = 'Enter a URL slug.';
  } else if (slug.length > SLUG_MAX_LENGTH) {
    errors.slug = `Keep the slug under ${SLUG_MAX_LENGTH} characters.`;
  } else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = 'Use lowercase letters, numbers and single hyphens only (for example “first-visit-guide”).';
  } else {
    const clash = ctx.articles.find((a) => a.id !== ctx.selfId && a.slug === slug);
    if (clash) errors.slug = `“${clash.title}” already uses this slug. Choose another.`;
  }

  // Summary.
  const summary = draft.summary.trim();
  if (summary.length > LIMITS.summary) errors.summary = `Keep the summary under ${LIMITS.summary} characters.`;
  else if (publish && !summary) {
    errors.summary = external ? 'Enter the approved short summary.' : 'Enter a short summary.';
  }

  // Category.
  if (draft.categoryId && !ctx.categories.some((c) => c.id === draft.categoryId)) {
    errors.categoryId = 'This category no longer exists. Choose another.';
  } else if (publish && !draft.categoryId) {
    errors.categoryId = 'Choose a category.';
  }

  // Tags.
  if (draft.tags.length > LIMITS.tags) errors.tags = `Use at most ${LIMITS.tags} tags.`;
  else if (draft.tags.some((t) => t.length > LIMITS.tag)) errors.tags = `Keep each tag under ${LIMITS.tag} characters.`;

  // Author.
  if (publish && !draft.author.trim()) errors.author = 'Enter the author.';

  // Publication date (no scheduled publishing in this phase).
  if (draft.publishedOn) {
    if (!isValidIsoDate(draft.publishedOn)) errors.publishedOn = 'Enter a valid date.';
    else if (publish && draft.publishedOn > today) {
      errors.publishedOn = 'Scheduled publishing isn’t available yet. Choose today or an earlier date.';
    }
  } else if (publish) {
    errors.publishedOn = 'Enter the publication date.';
  }

  // Cover image and its description.
  if (draft.coverMediaId && !ctx.media.some((m) => m.id === draft.coverMediaId)) {
    errors.coverMediaId = 'The selected image is no longer in the media library.';
  } else if (publish && !draft.coverMediaId) {
    errors.coverMediaId = external ? 'Choose the approved cover image.' : 'Choose a cover image.';
  }
  const alt = draft.coverAlt.trim();
  if (alt.length > LIMITS.coverAlt) errors.coverAlt = `Keep the description under ${LIMITS.coverAlt} characters.`;
  else if (alt && (VAGUE_ALT.test(alt) || alt.length < 10)) {
    errors.coverAlt = 'Describe what the image shows in a short sentence (not a file name or a single word).';
  } else if (draft.coverMediaId && !alt && publish) {
    errors.coverAlt = 'Describe the cover image for people using screen readers.';
  }
  if (draft.coverCredit.length > LIMITS.credit) errors.coverCredit = `Keep the credit under ${LIMITS.credit} characters.`;

  // Content.
  if (external) {
    const publisher = draft.externalPublisher.trim();
    if (publisher.length > LIMITS.publisher) errors.externalPublisher = `Keep the name under ${LIMITS.publisher} characters.`;
    else if (publish && !publisher) errors.externalPublisher = 'Enter the original publisher’s name.';

    if (draft.externalUrl.trim()) {
      const check = checkPublicUrl(draft.externalUrl);
      if (!check.ok) errors.externalUrl = check.message;
    } else if (publish) {
      errors.externalUrl = 'Enter the full URL of the original article.';
    }
  } else if (publish && ctx.bodyTextLength < 1) {
    errors.bodyHtml = 'Write the article content before publishing.';
  }

  // SEO (optional — falls back to title and summary).
  if (draft.seoTitle.length > LIMITS.seoTitle) errors.seoTitle = `Keep the SEO title under ${LIMITS.seoTitle} characters.`;
  if (draft.metaDescription.length > LIMITS.metaDescription) {
    errors.metaDescription = `Keep the meta description under ${LIMITS.metaDescription} characters.`;
  }

  return errors;
}

export function hasErrors(errors: ArticleErrors): boolean {
  return Object.keys(errors).length > 0;
}
