'use client';

import { Archive, ArchiveRestore, CheckCircle2, CircleDot, Eye, FileX, ImagePlus, RefreshCw, Save, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUnsavedChanges } from '@/components/layout/NavigationGuard';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Checkbox, Field, formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { useToast } from '@/components/ui/Toast';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository, useWorkspaceData } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { MediaPickerDialog } from '@/features/media/components/MediaPickerDialog';
import { formatCalendarDate, formatDateTime, todayIsoDate } from '@/lib/dates';
import { htmlToText } from '@/lib/sanitize';
import { slugify } from '@/lib/slug';
import { hostnameOf } from '@/lib/url';
import { KIND_LABELS, LIMITS, UNCATEGORIZED_LABEL, categoryName, draftOf, emptyDraft, type Article, type ArticleDraft, type ArticleKind } from '../model';
import { FIELD_ORDER, validateArticle, type ArticleErrors, type ArticleField } from '../validation';
import { ArticlePreview } from './ArticlePreview';
import { StatusBadge } from './ArticleBits';
import { RichTextEditor } from './RichTextEditor';
import { TagInput } from './TagInput';
import styles from './ArticleEditor.module.css';
import { IS_DEMO } from '@/config/app';

const FIELD_IDS: Record<ArticleField, string> = {
  title: 'article-title',
  slug: 'article-slug',
  summary: 'article-summary',
  categoryId: 'article-category',
  tags: 'article-tags',
  author: 'article-author',
  publishedOn: 'article-date',
  coverMediaId: 'article-cover-choose',
  coverAlt: 'article-cover-alt',
  coverCredit: 'article-cover-credit',
  seoTitle: 'article-seo-title',
  metaDescription: 'article-meta',
  bodyHtml: 'article-body',
  externalPublisher: 'article-publisher',
  externalUrl: 'article-url',
};

const FIELD_LABELS: Record<ArticleField, string> = {
  title: 'Title',
  slug: 'URL slug',
  summary: 'Summary',
  categoryId: 'Category',
  tags: 'Tags',
  author: 'Author',
  publishedOn: 'Publication date',
  coverMediaId: 'Cover image',
  coverAlt: 'Cover image description',
  coverCredit: 'Image credit',
  seoTitle: 'SEO title',
  metaDescription: 'Meta description',
  bodyHtml: 'Article content',
  externalPublisher: 'Publisher name',
  externalUrl: 'Source URL',
};

const serialise = (d: ArticleDraft) => JSON.stringify(d);

type Pending = 'publish' | 'unpublish' | 'delete' | null;

export function ArticleEditor({ article }: { article: Article | null }) {
  const data = useWorkspaceData();
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const router = useRouter();
  const notify = useToast();

  const [initial] = useState<ArticleDraft>(() =>
    article ? draftOf(article) : { ...emptyDraft('original', data.settings.defaultAuthor), publishedOn: todayIsoDate() },
  );
  const [draft, setDraft] = useState<ArticleDraft>(initial);
  // API mode: the version this editor last loaded or saved. Saving sends it, so the server refuses to overwrite a newer
  // change by someone else (409) instead of silently replacing it. undefined = use the workspace's current version.
  const [version, setVersion] = useState<number | undefined>(article?.version);
  const [baseline, setBaseline] = useState(() => serialise(initial));
  const [bodyTextLength, setBodyTextLength] = useState(() => htmlToText(initial.bodyHtml).length);
  const [slugTouched, setSlugTouched] = useState(!!article);
  const [attempt, setAttempt] = useState<'draft' | 'publish' | null>(null);
  const [serverErrors, setServerErrors] = useState<ArticleErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const current = article ? data.articles.find((a) => a.id === article.id) ?? article : null;
  const status = current?.status ?? 'draft';
  const dirty = serialise(draft) !== baseline;
  useUnsavedChanges(dirty);

  const ctx = useMemo(
    () => ({ articles: data.articles, categories: data.categories, media: data.media, selfId: current?.id ?? null, bodyTextLength }),
    [data.articles, data.categories, data.media, current?.id, bodyTextLength],
  );
  const errors: ArticleErrors = useMemo(() => {
    if (!attempt) return {};
    // Live validation in the mode last attempted, plus any repository messages (cleared on the next edit).
    return { ...serverErrors, ...validateArticle(draft, attempt, ctx) };
  }, [attempt, draft, ctx, serverErrors]);
  const errorFields = FIELD_ORDER.filter((f) => errors[f]);

  const cover = data.media.find((m) => m.id === draft.coverMediaId);
  const otherFeatured = data.articles.find((a) => a.id !== current?.id && a.status === 'published' && a.featured);
  const external = draft.kind === 'external';

  const change = (fn: (d: ArticleDraft) => ArticleDraft) => {
    setDraft(fn);
    setServerErrors((prev) => (Object.keys(prev).length ? {} : prev));
  };
  const update = <K extends keyof ArticleDraft>(key: K, value: ArticleDraft[K]) => change((d) => ({ ...d, [key]: value }));

  const setTitle = (title: string) => change((d) => ({ ...d, title, slug: slugTouched ? d.slug : slugify(title) }));

  const focusSummary = () => window.setTimeout(() => summaryRef.current?.focus(), 0);

  const afterSave = (saved: Article, message: string) => {
    // Keep the editor's own HTML (identical content) so the form stays clean after saving.
    const next = { ...draftOf(saved), bodyHtml: draft.bodyHtml };
    setDraft(next);
    setBaseline(serialise(next));
    setServerErrors({});
    setAttempt(null);
    setFormError(null);
    setSlugTouched(true);
    setVersion(saved.version);
    notify(message);
    if (!article) router.replace(`/blogs/articles/${saved.id}`);
  };

  const handleError = (error: unknown, mode: 'draft' | 'publish') => {
    if (error instanceof DataError && error.code === 'validation') {
      setServerErrors((error.fieldErrors ?? {}) as ArticleErrors);
      setAttempt(mode);
      setFormError(null);
      focusSummary();
      return;
    }
    setFormError(errorMessage(error));
    focusSummary();
  };

  const saveDraft = async () => {
    const mode = status === 'published' ? 'publish' : 'draft';
    const local = validateArticle(draft, mode, ctx);
    setAttempt(mode);
    if (Object.keys(local).length) {
      setServerErrors({});
      focusSummary();
      return;
    }
    setSaving('draft');
    try {
      const saved = await repository.saveArticle(current?.id ?? null, draft, actor, { version });
      afterSave(saved, article ? 'Changes saved.' : 'Draft saved.');
    } catch (error) {
      handleError(error, mode);
    } finally {
      setSaving(null);
    }
  };

  const requestPublish = () => {
    const local = validateArticle(draft, 'publish', ctx);
    setAttempt('publish');
    setServerErrors({});
    if (Object.keys(local).length) {
      focusSummary();
      return;
    }
    setFormError(null);
    setPending('publish');
  };

  const publish = async () => {
    setSaving('publish');
    try {
      const saved = await repository.publishArticle(current?.id ?? null, draft, actor, { version });
      afterSave(
        saved,
        IS_DEMO
          ? status === 'published'
            ? 'Published article updated (demo only).'
            : 'Article published in the demo workspace.'
          : status === 'published'
            ? 'Published article updated.'
            : 'Article published.',
      );
    } catch (error) {
      setPending(null);
      handleError(error, 'publish');
    } finally {
      setSaving(null);
    }
  };

  // Ctrl/Cmd + S saves.
  const saveRef = useRef(saveDraft);
  useEffect(() => {
    saveRef.current = status === 'published' ? async () => requestPublish() : saveDraft;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const err = (field: ArticleField) => errors[field];
  const title = current ? current.title : 'New article';

  const saveState = saving ? (
    <span className={styles.saveState} aria-live="polite">
      Saving…
    </span>
  ) : dirty ? (
    <span className={styles.saveState} data-state="dirty" data-testid="save-state">
      <CircleDot aria-hidden="true" />
      Unsaved changes
    </span>
  ) : current ? (
    <span className={styles.saveState} data-state="saved" data-testid="save-state">
      <CheckCircle2 aria-hidden="true" />
      Saved {formatDateTime(current.updatedAt)}
    </span>
  ) : (
    <span className={styles.saveState} data-testid="save-state">
      Not saved yet
    </span>
  );

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Overview', href: '/overview' },
          { label: 'Blogs' },
          { label: 'All articles', href: '/blogs/articles' },
          { label: current ? 'Edit article' : 'New article' },
        ]}
        title={title}
        meta={
          <div className={styles.statusLine}>
            <StatusBadge status={status} />
            <Badge tone={external ? 'clay' : 'teal'}>{KIND_LABELS[draft.kind]}</Badge>
            {saveState}
          </div>
        }
        actions={
          <div className={styles.headerActions}>
            <Button icon={<Eye aria-hidden="true" />} onClick={() => setPreviewOpen(true)}>
              Preview
            </Button>
            {status !== 'published' && (
              <Button icon={<Save aria-hidden="true" />} busy={saving === 'draft'} disabled={!!saving} onClick={saveDraft}>
                {status === 'archived' ? 'Save changes' : 'Save draft'}
              </Button>
            )}
            <Button variant="primary" icon={<Send aria-hidden="true" />} disabled={!!saving} onClick={requestPublish}>
              {status === 'published' ? 'Update published article' : 'Publish…'}
            </Button>
          </div>
        }
      />

      <div ref={summaryRef} tabIndex={-1} style={{ outline: 'none' }}>
        {formError && (
          <Alert tone="error" title="Not saved" className={styles.errorSummary} live>
            {formError}
          </Alert>
        )}
        {errorFields.length > 0 && (
          <Alert
            tone="error"
            title={
              attempt === 'publish'
                ? `Fix ${errorFields.length} ${errorFields.length === 1 ? 'item' : 'items'} before publishing`
                : `Fix ${errorFields.length} ${errorFields.length === 1 ? 'item' : 'items'} before saving`
            }
            className={styles.errorSummary}
            live
          >
            {attempt === 'draft' && <p>Drafts can be incomplete, but what is filled in must be valid.</p>}
            <ul>
              {errorFields.map((f) => (
                <li key={f}>
                  <a
                    href={`#${FIELD_IDS[f]}`}
                    onClick={(e) => {
                      e.preventDefault();
                      const el = document.getElementById(FIELD_IDS[f]);
                      el?.scrollIntoView({ block: 'center' });
                      el?.focus();
                    }}
                  >
                    {FIELD_LABELS[f]}: {errors[f]}
                  </a>
                </li>
              ))}
            </ul>
          </Alert>
        )}
      </div>
      {(formError || errorFields.length > 0) && <div style={{ height: 'var(--space-5)' }} />}

      <form
        className={styles.layout}
        noValidate
        aria-label="Article"
        onSubmit={(e) => {
          e.preventDefault();
          void saveDraft();
        }}
      >
        <div className={styles.main}>
          <Panel title="Content type" titleId="type-title">
            <fieldset className={styles.kinds}>
              <legend className="visually-hidden">Content type</legend>
              {(['original', 'external'] as ArticleKind[]).map((kind) => (
                <label key={kind} className={styles.kind}>
                  <input type="radio" name="kind" value={kind} checked={draft.kind === kind} onChange={() => update('kind', kind)} />
                  <span className={styles.kindText}>
                    <span className={styles.kindTitle}>{KIND_LABELS[kind]}</span>
                    <span className={styles.kindDesc}>
                      {kind === 'original'
                        ? 'Written for Stride, with full rich-text content.'
                        : 'A summary that links to another publisher’s article. The full text is never copied.'}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            {external && bodyTextLength > 0 && (
              <Alert tone="warning" className={styles.note}>
                External resources don’t include written content. Saving as an external resource removes the article text.
              </Alert>
            )}
          </Panel>

          <Panel title="Article details" titleId="details-title">
            <div className={styles.fields}>
              <Field id={FIELD_IDS.title} label="Title" error={err('title')} count={{ value: draft.title.length, max: LIMITS.title }}>
                {(control) => <input {...control} className={formStyles.control} value={draft.title} onChange={(e) => setTitle(e.target.value)} />}
              </Field>
              <Field
                id={FIELD_IDS.slug}
                label="URL slug"
                hint={
                  slugTouched
                    ? 'Lowercase words separated by hyphens. Changing the slug of a published article changes its address.'
                    : 'Generated from the title until you edit it.'
                }
                error={err('slug')}
              >
                {(control) => (
                  <div className={styles.slugRow}>
                    <div className={formStyles.inputGroup}>
                      <span className={formStyles.prefix} aria-hidden="true">
                        /blog/
                      </span>
                      <input
                        {...control}
                        className={formStyles.control}
                        value={draft.slug}
                        autoCapitalize="none"
                        spellCheck={false}
                        onChange={(e) => {
                          setSlugTouched(true);
                          update('slug', e.target.value.toLowerCase().replace(/\s+/g, '-'));
                        }}
                      />
                    </div>
                    <Button
                      icon={<RefreshCw aria-hidden="true" />}
                      disabled={!draft.title.trim()}
                      onClick={() => {
                        update('slug', slugify(draft.title));
                        setSlugTouched(false);
                      }}
                    >
                      From title
                    </Button>
                  </div>
                )}
              </Field>
              <Field
                id={FIELD_IDS.summary}
                label={external ? 'Approved short summary' : 'Short summary'}
                hint={external ? 'Use only the summary approved for sharing — never paste the publisher’s full text.' : 'Shown on article cards and under the title.'}
                error={err('summary')}
                count={{ value: draft.summary.length, max: LIMITS.summary }}
              >
                {(control) => (
                  <textarea {...control} className={formStyles.control} rows={3} value={draft.summary} onChange={(e) => update('summary', e.target.value)} />
                )}
              </Field>
            </div>
          </Panel>

          {external ? (
            <Panel title="External resource" titleId="external-title">
              <div className={styles.fields}>
                <Alert tone="info">
                  This entry is clearly labelled as an external resource and links readers to the original publisher instead of
                  reproducing the article.
                </Alert>
                <Field
                  id={FIELD_IDS.externalPublisher}
                  label="Original publisher name"
                  error={err('externalPublisher')}
                  count={{ value: draft.externalPublisher.length, max: LIMITS.publisher }}
                >
                  {(control) => (
                    <input {...control} className={formStyles.control} value={draft.externalPublisher} onChange={(e) => update('externalPublisher', e.target.value)} />
                  )}
                </Field>
                <Field id={FIELD_IDS.externalUrl} label="Full source URL" hint="The complete https:// address of the original article." error={err('externalUrl')}>
                  {(control) => (
                    <input
                      {...control}
                      className={formStyles.control}
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="https://"
                      value={draft.externalUrl}
                      onChange={(e) => update('externalUrl', e.target.value)}
                      onBlur={() => attempt === null && draft.externalUrl.trim() && setAttempt('draft')}
                    />
                  )}
                </Field>
              </div>
            </Panel>
          ) : (
            <Panel title={<span id="article-body-label">Article content</span>} titleId="content-title">
              <div className={formStyles.field}>
                {err('bodyHtml') && (
                  <p id="article-body-error" className={formStyles.error}>
                    {err('bodyHtml')}
                  </p>
                )}
                <RichTextEditor
                  id={FIELD_IDS.bodyHtml}
                  labelledBy="article-body-label"
                  describedBy={err('bodyHtml') ? 'article-body-error' : undefined}
                  invalid={!!err('bodyHtml')}
                  initialHtml={initial.bodyHtml}
                  onReady={(html, length) => {
                    // Adopt the editor's normalised HTML as both the current and the saved body.
                    setDraft((d) => ({ ...d, bodyHtml: html }));
                    setBaseline((b) => serialise({ ...(JSON.parse(b) as ArticleDraft), bodyHtml: html }));
                    setBodyTextLength(length);
                  }}
                  onChange={(html, length) => {
                    update('bodyHtml', html);
                    setBodyTextLength(length);
                  }}
                />
              </div>
            </Panel>
          )}

          <Panel title="Cover image" titleId="cover-title">
            <div className={styles.cover}>
              <div className={styles.coverPreview}>
                {cover ? (
                  <img src={cover.src} alt="" width={cover.width} height={cover.height} />
                ) : (
                  <div className={styles.coverEmpty} data-invalid={!!err('coverMediaId') || undefined}>
                    No cover image
                  </div>
                )}
                {cover?.illustrative && <Badge tone="outline">Generated illustration (sample)</Badge>}
                <div className={styles.buttonRow}>
                  <Button
                    id={FIELD_IDS.coverMediaId}
                    size="sm"
                    icon={<ImagePlus aria-hidden="true" />}
                    aria-describedby={err('coverMediaId') ? 'cover-error' : undefined}
                    onClick={() => setCoverPickerOpen(true)}
                  >
                    {cover ? 'Replace' : 'Choose image'}
                  </Button>
                  {cover && (
                    <Button
                      size="sm"
                      variant="dangerGhost"
                      onClick={() => setDraft((d) => ({ ...d, coverMediaId: null, coverAlt: '', coverCredit: '' }))}
                    >
                      Remove
                    </Button>
                  )}
                </div>
                {err('coverMediaId') && (
                  <p id="cover-error" className={formStyles.error}>
                    {err('coverMediaId')}
                  </p>
                )}
              </div>
              <div className={styles.fields}>
                <Field
                  id={FIELD_IDS.coverAlt}
                  label="Image description (alt text)"
                  hint="Describe what the image shows for people who can’t see it. Don’t start with “Image of”."
                  error={err('coverAlt')}
                  count={{ value: draft.coverAlt.length, max: LIMITS.coverAlt }}
                >
                  {(control) => (
                    <textarea {...control} className={formStyles.control} rows={3} value={draft.coverAlt} onChange={(e) => update('coverAlt', e.target.value)} />
                  )}
                </Field>
                <Field id={FIELD_IDS.coverCredit} label="Image credit" optional error={err('coverCredit')}>
                  {(control) => (
                    <input {...control} className={formStyles.control} value={draft.coverCredit} onChange={(e) => update('coverCredit', e.target.value)} />
                  )}
                </Field>
              </div>
            </div>
          </Panel>

          <Panel title="Search engine listing" titleId="seo-title">
            <div className={styles.fields}>
              <Field
                id={FIELD_IDS.seoTitle}
                label="SEO title"
                optional
                hint="Leave blank to use the article title."
                error={err('seoTitle')}
                count={{ value: draft.seoTitle.length, max: LIMITS.seoTitle }}
              >
                {(control) => (
                  <input {...control} className={formStyles.control} placeholder={draft.title} value={draft.seoTitle} onChange={(e) => update('seoTitle', e.target.value)} />
                )}
              </Field>
              <Field
                id={FIELD_IDS.metaDescription}
                label="Meta description"
                optional
                hint="Leave blank to use the summary."
                error={err('metaDescription')}
                count={{ value: draft.metaDescription.length, max: LIMITS.metaDescription }}
              >
                {(control) => (
                  <textarea
                    {...control}
                    className={formStyles.control}
                    rows={2}
                    placeholder={draft.summary}
                    value={draft.metaDescription}
                    onChange={(e) => update('metaDescription', e.target.value)}
                  />
                )}
              </Field>
              <div className={styles.serp} aria-label="Search result example">
                <span className={styles.serpUrl}>stridephysical.com › blog › {draft.slug || 'article-slug'}</span>
                <span className={styles.serpTitle}>{(draft.seoTitle || draft.title || 'Article title').slice(0, 70)}</span>
                <span className={styles.serpDesc}>{(draft.metaDescription || draft.summary || 'The summary appears here.').slice(0, 170)}</span>
              </div>
            </div>
          </Panel>
        </div>

        <div className={styles.side}>
          <Panel title="Publishing" titleId="publishing-title">
            <div className={styles.fields}>
              <dl className={styles.facts}>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={status} />
                </dd>
                {current?.firstPublishedAt && (
                  <>
                    <dt>First published</dt>
                    <dd>{formatDateTime(current.firstPublishedAt)}</dd>
                  </>
                )}
                {current && (
                  <>
                    <dt>Last updated</dt>
                    <dd>
                      {formatDateTime(current.updatedAt)} by {current.updatedBy}
                    </dd>
                  </>
                )}
              </dl>
              <Field
                id={FIELD_IDS.publishedOn}
                label="Publication date"
                hint={
                  IS_DEMO
                    ? 'Shown on the article. Scheduled publishing isn’t available yet: articles go live in the demo when you publish, so future dates can’t be used.'
                    : 'Shown on the article. Scheduled publishing isn’t available yet: articles go live when you publish, so future dates can’t be used.'
                }
                error={err('publishedOn')}
              >
                {(control) => (
                  <input
                    {...control}
                    className={formStyles.control}
                    type="date"
                    max={todayIsoDate()}
                    value={draft.publishedOn ?? ''}
                    onChange={(e) => update('publishedOn', e.target.value || null)}
                  />
                )}
              </Field>
              <Checkbox
                id="article-featured"
                label="Feature this article"
                checked={draft.featured}
                onChange={(v) => update('featured', v)}
                description={
                  draft.featured && otherFeatured
                    ? `Only one published article can be featured. Publishing will replace “${otherFeatured.title}”.`
                    : 'Highlights the article at the top of the blog. Takes effect while the article is published.'
                }
              />
            </div>
          </Panel>

          <Panel title="Organisation" titleId="organisation-title">
            <div className={styles.fields}>
              <Field id={FIELD_IDS.categoryId} label="Category" error={err('categoryId')}>
                {(control) => (
                  <select {...control} className={formStyles.control} value={draft.categoryId ?? ''} onChange={(e) => update('categoryId', e.target.value || null)}>
                    <option value="">{UNCATEGORIZED_LABEL}</option>
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field id={FIELD_IDS.tags} label="Tags" optional hint="Press Enter or type a comma after each tag." error={err('tags')}>
                {(control) => (
                  <TagInput
                    id={control.id}
                    describedBy={control['aria-describedby']}
                    invalid={!!control['aria-invalid']}
                    tags={draft.tags}
                    onChange={(tags) => update('tags', tags)}
                  />
                )}
              </Field>
              <Field id={FIELD_IDS.author} label="Author" error={err('author')}>
                {(control) => (
                  <>
                    <input
                      {...control}
                      className={formStyles.control}
                      list="author-suggestions"
                      value={draft.author}
                      onChange={(e) => update('author', e.target.value)}
                    />
                    <datalist id="author-suggestions">
                      {[...new Set([data.settings.defaultAuthor, ...data.people.filter((p) => p.status === 'active').map((p) => p.name)])].map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </>
                )}
              </Field>
            </div>
          </Panel>

          {current && (
            <Panel title="More actions" titleId="more-title">
              <div className={styles.fields}>
                {dirty && <p className={styles.note}>Save or discard your changes to use these actions.</p>}
                <div className={styles.buttonRow}>
                  {status === 'published' && (
                    <Button size="sm" icon={<FileX aria-hidden="true" />} disabled={dirty} onClick={() => setPending('unpublish')}>
                      Unpublish
                    </Button>
                  )}
                  {status === 'archived' ? (
                    <Button
                      size="sm"
                      icon={<ArchiveRestore aria-hidden="true" />}
                      disabled={dirty}
                      onClick={async () => {
                        try {
                          setVersion((await repository.restoreArticle(current.id, actor)).version);
                          notify('Restored to drafts.');
                        } catch (e) {
                          notify(errorMessage(e), 'error');
                        }
                      }}
                    >
                      Restore to drafts
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      icon={<Archive aria-hidden="true" />}
                      disabled={dirty}
                      onClick={async () => {
                        try {
                          await repository.archiveArticles([current.id], actor);
                          setVersion(undefined); // archiving changed the version on the server
                          setDraft((d) => ({ ...d, featured: false }));
                          setBaseline(serialise({ ...draft, featured: false }));
                          notify('Article archived.');
                        } catch (e) {
                          notify(errorMessage(e), 'error');
                        }
                      }}
                    >
                      Archive
                    </Button>
                  )}
                  <ButtonLink size="sm" variant="ghost" href={`/blogs/articles/${current.id}/preview`}>
                    Open saved preview
                  </ButtonLink>
                  <Button size="sm" variant="dangerGhost" icon={<Trash2 aria-hidden="true" />} onClick={() => setPending('delete')}>
                    Delete…
                  </Button>
                </div>
              </div>
            </Panel>
          )}
        </div>
      </form>

      <MediaPickerDialog
        open={coverPickerOpen}
        mode="cover"
        selectedId={draft.coverMediaId}
        onClose={() => setCoverPickerOpen(false)}
        onSelect={(media) => {
          setDraft((d) => ({
            ...d,
            coverMediaId: media.id,
            coverAlt: d.coverMediaId === media.id && d.coverAlt ? d.coverAlt : media.alt,
            coverCredit: d.coverMediaId === media.id && d.coverCredit ? d.coverCredit : media.credit,
          }));
          setCoverPickerOpen(false);
        }}
      />

      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} size="full" title="Preview" description="Shows your current changes, including unsaved ones. Nothing is published.">
        <ArticlePreview
          article={draft}
          cover={cover}
          categoryLabel={categoryName(data.categories, draft.categoryId)}
          blogName={data.settings.blogName}
        />
      </Dialog>

      <ConfirmDialog
        open={pending === 'publish'}
        title={status === 'published' ? 'Update the published article?' : 'Publish this article?'}
        confirmLabel={status === 'published' ? 'Update article' : 'Publish article'}
        onClose={() => setPending(null)}
        onConfirm={publish}
      >
        <p>
          <strong>{draft.title}</strong>
          {external && draft.externalUrl ? ` — links to ${hostnameOf(draft.externalUrl)}` : ''}
        </p>
        <ul style={{ margin: 0, paddingLeft: '1.1em' }}>
          <li>Publication date: {formatCalendarDate(draft.publishedOn)}</li>
          <li>Category: {categoryName(data.categories, draft.categoryId)}</li>
          {draft.featured && <li>{otherFeatured ? `Becomes the featured article, replacing “${otherFeatured.title}”.` : 'Becomes the featured article.'}</li>}
        </ul>
        <Alert tone="info">
          {IS_DEMO
            ? 'Phase 1 demo: this updates the sample workspace in your browser only. The live website is not changed.'
            : 'The article becomes public on the Stride blog feed as soon as you publish. You can unpublish it at any time.'}
        </Alert>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'unpublish'}
        title="Unpublish this article?"
        confirmLabel="Unpublish"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (!current) return;
          const saved = await repository.unpublishArticle(current.id, actor);
          setVersion(saved.version);
          notify('Article unpublished. It is now a draft.');
          setDraft((d) => ({ ...d, featured: saved.featured }));
        }}
      >
        <p>{IS_DEMO ? 'The article moves back to drafts. In Phase 1 this changes the demo only.' : 'The article moves back to drafts and stops being public.'}</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending === 'delete'}
        title="Delete this article?"
        confirmLabel="Delete article"
        tone="danger"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (!current) return;
          await repository.deleteArticle(current.id, actor);
          setBaseline(serialise(draft));
          notify(`Deleted “${current.title}”.`);
          router.replace('/blogs/articles');
        }}
      >
        <p>
          “{current?.title}” will be permanently removed{IS_DEMO ? ' from this demo workspace' : ''}. This can’t be undone.
        </p>
      </ConfirmDialog>

      <p className={styles.note} style={{ marginTop: 'var(--space-6)' }}>
        Tip: press Ctrl+S (⌘S on Mac) to save. <Link href="/blogs/articles">Back to all articles</Link>
      </p>
    </>
  );
}
