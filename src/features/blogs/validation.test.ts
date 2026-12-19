import { describe, expect, it } from 'vitest';
import { slugify, uniqueSlug } from '@/lib/slug';
import { checkPublicUrl, isSafeContentHref } from '@/lib/url';
import { emptyDraft, type ArticleDraft } from './model';
import { validateArticle, type ValidationContext } from './validation';

const ctx: ValidationContext = {
  articles: [{ id: 'a1', slug: 'taken-slug', title: 'Existing' }],
  categories: [{ id: 'c1', name: 'Cat', slug: 'cat', description: '' }],
  media: [{ id: 'm1' }],
  selfId: null,
  bodyTextLength: 20,
  today: '2026-12-19',
};

const complete = (over: Partial<ArticleDraft> = {}): ArticleDraft => ({
  ...emptyDraft('original', 'Stride'),
  title: 'A title',
  slug: 'a-title',
  summary: 'Summary',
  categoryId: 'c1',
  publishedOn: '2026-12-01',
  coverMediaId: 'm1',
  coverAlt: 'A clinician guides an exercise.',
  bodyHtml: '<p>Body text here</p>',
  ...over,
});

describe('slugs', () => {
  it('slugifies titles', () => {
    expect(slugify('What’s new: Knee & Hip Care!')).toBe('whats-new-knee-and-hip-care');
    expect(slugify('Café  résumé')).toBe('cafe-resume');
  });
  it('finds a unique slug', () => {
    expect(uniqueSlug('a', ['a', 'a-2'])).toBe('a-3');
  });
});

describe('URLs', () => {
  it('accepts public https URLs only', () => {
    expect(checkPublicUrl('https://www.example.org/x').ok).toBe(true);
    expect(checkPublicUrl('http://www.example.org/x').ok).toBe(false);
    expect(checkPublicUrl('javascript:alert(1)').ok).toBe(false);
    expect(checkPublicUrl('https://localhost/x').ok).toBe(false);
    expect(checkPublicUrl('https://a:b@example.org').ok).toBe(false);
  });
  it('limits content links', () => {
    expect(isSafeContentHref('/services')).toBe(true);
    expect(isSafeContentHref('mailto:hi@example.com')).toBe(true);
    expect(isSafeContentHref('//evil.example')).toBe(false);
    expect(isSafeContentHref('data:text/html,hi')).toBe(false);
  });
});

describe('article validation', () => {
  it('lets drafts be incomplete but requires a title', () => {
    expect(validateArticle({ ...emptyDraft('original', ''), title: 'Only a title' }, 'draft', ctx)).toEqual({});
    expect(validateArticle(emptyDraft('original', ''), 'draft', ctx).title).toBeDefined();
  });
  it('requires publishing fields', () => {
    const errors = validateArticle({ ...emptyDraft('original', ''), title: 'T' }, 'publish', ctx);
    expect(Object.keys(errors).sort()).toEqual(['author', 'categoryId', 'coverMediaId', 'publishedOn', 'slug', 'summary'].sort());
    expect(validateArticle(complete(), 'publish', ctx)).toEqual({});
  });
  it('rejects duplicate and malformed slugs', () => {
    expect(validateArticle(complete({ slug: 'taken-slug' }), 'draft', ctx).slug).toMatch(/already uses/);
    expect(validateArticle(complete({ slug: 'Bad Slug' }), 'draft', ctx).slug).toMatch(/lowercase/);
    expect(validateArticle(complete({ slug: 'taken-slug' }), 'draft', { ...ctx, selfId: 'a1' }).slug).toBeUndefined();
  });
  it('refuses future publication dates (no scheduling)', () => {
    expect(validateArticle(complete({ publishedOn: '2027-01-01' }), 'publish', ctx).publishedOn).toMatch(/Scheduled publishing/);
  });
  it('requires a meaningful cover description', () => {
    expect(validateArticle(complete({ coverAlt: '' }), 'publish', ctx).coverAlt).toBeDefined();
    expect(validateArticle(complete({ coverAlt: 'photo.jpg' }), 'publish', ctx).coverAlt).toBeDefined();
  });
  it('validates external resources', () => {
    const ext = complete({ kind: 'external', bodyHtml: '', externalPublisher: 'Pub', externalUrl: 'ftp://x.org' });
    expect(validateArticle(ext, 'publish', { ...ctx, bodyTextLength: 0 }).externalUrl).toBeDefined();
    expect(validateArticle({ ...ext, externalUrl: 'https://x.org/a' }, 'publish', { ...ctx, bodyTextLength: 0 })).toEqual({});
  });
  it('requires body content for original articles when publishing', () => {
    expect(validateArticle(complete(), 'publish', { ...ctx, bodyTextLength: 0 }).bodyHtml).toBeDefined();
  });
});
