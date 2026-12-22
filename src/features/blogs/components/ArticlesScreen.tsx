'use client';

import { Archive, ArchiveRestore, Copy, Eye, FileX, Pencil, Plus, Search, SearchX, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { ActionMenu, type MenuEntry } from '@/components/ui/ActionMenu';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Panel } from '@/components/ui/Panel';
import { EmptyState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { errorMessage } from '@/data/errors';
import { useRepository, useWorkspaceData } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { formatShortDate } from '@/lib/dates';
import { STATUS_LABELS, UNCATEGORIZED_LABEL, categoryName, type Article, type ArticleStatus } from '../model';
import { CoverThumb, FeaturedBadge, KindBadge, StatusBadge } from './ArticleBits';
import styles from './ArticlesScreen.module.css';
import { IS_DEMO } from '@/config/app';

const PAGE_SIZE = 8;

type SortKey = 'updated-desc' | 'updated-asc' | 'title-asc' | 'title-desc' | 'published-desc';
const SORTS: Record<SortKey, { label: string; compare: (a: Article, b: Article) => number }> = {
  'updated-desc': { label: 'Last updated (newest)', compare: (a, b) => b.updatedAt.localeCompare(a.updatedAt) },
  'updated-asc': { label: 'Last updated (oldest)', compare: (a, b) => a.updatedAt.localeCompare(b.updatedAt) },
  'title-asc': { label: 'Title (A–Z)', compare: (a, b) => a.title.localeCompare(b.title) },
  'title-desc': { label: 'Title (Z–A)', compare: (a, b) => b.title.localeCompare(a.title) },
  'published-desc': {
    label: 'Publication date (newest)',
    compare: (a, b) => (b.publishedOn ?? '').localeCompare(a.publishedOn ?? '') || b.updatedAt.localeCompare(a.updatedAt),
  },
};

const STATUS_FILTERS = ['all', 'draft', 'published', 'archived'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

type Pending =
  | { kind: 'delete'; article: Article }
  | { kind: 'unpublish'; article: Article }
  | { kind: 'bulk-archive'; ids: string[] }
  | null;

export function ArticlesScreen() {
  const { articles, categories, media } = useWorkspaceData();
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const params = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);

  const initialStatus = params.get('status');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>(
    STATUS_FILTERS.includes(initialStatus as StatusFilter) ? (initialStatus as StatusFilter) : 'all',
  );
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<SortKey>('updated-desc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<Pending>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles
      .filter((a) => status === 'all' || a.status === status)
      .filter((a) => category === 'all' || (category === 'none' ? !a.categoryId || !categories.some((c) => c.id === a.categoryId) : a.categoryId === category))
      .filter(
        (a) =>
          !q ||
          [a.title, a.summary, a.author, a.slug, a.externalPublisher, ...a.tags].some((field) => field.toLowerCase().includes(q)),
      )
      .sort(SORTS[sort].compare);
  }, [articles, categories, query, status, category, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const filtersActive = query.trim() !== '' || status !== 'all' || category !== 'all';

  // Selection only ever holds articles that still exist and can be archived.
  const archivable = new Set(articles.filter((a) => a.status !== 'archived').map((a) => a.id));
  const selectedIds = [...selected].filter((id) => archivable.has(id));
  const selectablePageIds = pageItems.filter((a) => a.status !== 'archived').map((a) => a.id);
  const allOnPageSelected = selectablePageIds.length > 0 && selectablePageIds.every((id) => selected.has(id));

  const updateFilter = <T,>(setter: (v: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      notify(success);
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  const menuFor = (a: Article): MenuEntry[] => [
    {
      label: 'Duplicate as draft',
      icon: <Copy aria-hidden="true" />,
      onSelect: () =>
        run(async () => {
          const copy = await repository.duplicateArticle(a.id, actor);
          setStatus('all');
          setQuery('');
          setCategory('all');
          setSort('updated-desc');
          setPage(1);
          return copy;
        }, `Duplicated “${a.title}” as a new draft.`),
    },
    ...(a.status === 'published'
      ? [{ label: 'Unpublish', icon: <FileX aria-hidden="true" />, onSelect: () => setPending({ kind: 'unpublish', article: a }) }]
      : []),
    a.status === 'archived'
      ? {
          label: 'Restore to drafts',
          icon: <ArchiveRestore aria-hidden="true" />,
          onSelect: () => run(() => repository.restoreArticle(a.id, actor), `Restored “${a.title}” to drafts.`),
        }
      : {
          label: 'Archive',
          icon: <Archive aria-hidden="true" />,
          onSelect: () => run(() => repository.archiveArticles([a.id], actor), `Archived “${a.title}”.`),
        },
    { type: 'separator' },
    { label: 'Delete…', icon: <Trash2 aria-hidden="true" />, tone: 'danger', onSelect: () => setPending({ kind: 'delete', article: a }) },
  ];

  const clearFilters = () => {
    setQuery('');
    setStatus('all');
    setCategory('all');
    setPage(1);
    searchRef.current?.focus();
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Blogs' }, { label: 'All articles' }]}
        title="All articles"
        description={
          IS_DEMO
            ? 'Original Stride articles and links to external resources. Publishing here updates this demo only — not the live website.'
            : 'Original Stride articles and links to external resources. Published articles are public on the Stride blog feed.'
        }
        actions={
          <ButtonLink href="/blogs/articles/new" variant="primary" icon={<Plus aria-hidden="true" />}>
            Create article
          </ButtonLink>
        }
      />

      <Panel flush>
        <div className={styles.toolbar} role="search" aria-label="Filter articles">
          <div className={formStyles.field}>
            <label htmlFor="article-search" className={formStyles.label}>
              Search
            </label>
            <div className={styles.searchWrap}>
              <Search aria-hidden="true" />
              <input
                ref={searchRef}
                id="article-search"
                type="search"
                className={formStyles.control}
                placeholder="Title, summary, tag or author"
                value={query}
                onChange={(e) => updateFilter(setQuery)(e.target.value)}
              />
            </div>
          </div>
          <div className={formStyles.field}>
            <label htmlFor="filter-status" className={formStyles.label}>
              Status
            </label>
            <select
              id="filter-status"
              className={formStyles.control}
              value={status}
              onChange={(e) => updateFilter(setStatus)(e.target.value as StatusFilter)}
            >
              <option value="all">All statuses</option>
              {(['draft', 'published', 'archived'] as ArticleStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div className={formStyles.field}>
            <label htmlFor="filter-category" className={formStyles.label}>
              Category
            </label>
            <select id="filter-category" className={formStyles.control} value={category} onChange={(e) => updateFilter(setCategory)(e.target.value)}>
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="none">{UNCATEGORIZED_LABEL}</option>
            </select>
          </div>
          <div className={formStyles.field}>
            <label htmlFor="sort" className={formStyles.label}>
              Sort by
            </label>
            <select id="sort" className={formStyles.control} value={sort} onChange={(e) => updateFilter(setSort)(e.target.value as SortKey)}>
              {Object.entries(SORTS).map(([key, s]) => (
                <option key={key} value={key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <Button variant="ghost" icon={<X aria-hidden="true" />} onClick={clearFilters} disabled={!filtersActive}>
            Clear filters
          </Button>
        </div>

        {selectedIds.length > 0 && (
          <div className={styles.bulkBar} role="region" aria-label="Bulk actions">
            <span>
              {selectedIds.length} selected
            </span>
            <Button size="sm" variant="primary" icon={<Archive aria-hidden="true" />} onClick={() => setPending({ kind: 'bulk-archive', ids: selectedIds })}>
              Archive selected
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
          </div>
        )}

        <p className={styles.resultCount} aria-live="polite" data-testid="result-count">
          {filtered.length === articles.length
            ? `${articles.length} article${articles.length === 1 ? '' : 's'}`
            : `${filtered.length} of ${articles.length} articles match`}
        </p>

        {articles.length === 0 ? (
          <EmptyState
            title="No articles yet"
            actions={
              <ButtonLink href="/blogs/articles/new" variant="primary" icon={<Plus aria-hidden="true" />}>
                Create the first article
              </ButtonLink>
            }
          >
            Write an original Stride article or link to a helpful resource from another publisher.
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<SearchX aria-hidden="true" />}
            title="No articles match these filters"
            actions={<Button onClick={clearFilters}>Clear filters</Button>}
          >
            Try a different search term, status or category.
          </EmptyState>
        ) : (
          <>
            <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Articles table (scrolls horizontally)">
              <table className={styles.table}>
                <caption className="visually-hidden">Articles, sorted by {SORTS[sort].label.toLowerCase()}</caption>
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        type="checkbox"
                        className={styles.check}
                        aria-label="Select all articles on this page that can be archived"
                        checked={allOnPageSelected}
                        disabled={selectablePageIds.length === 0}
                        onChange={(e) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            selectablePageIds.forEach((id) => (e.target.checked ? next.add(id) : next.delete(id)));
                            return next;
                          })
                        }
                      />
                    </th>
                    <th scope="col">
                      <span className="visually-hidden">Cover</span>
                    </th>
                    <th scope="col">Title</th>
                    <th scope="col">Category</th>
                    <th scope="col">Author</th>
                    <th scope="col">Status</th>
                    <th scope="col">Updated</th>
                    <th scope="col">
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((a) => {
                    const cover = media.find((m) => m.id === a.coverMediaId);
                    const cat = categoryName(categories, a.categoryId);
                    const isSelected = selected.has(a.id) && a.status !== 'archived';
                    return (
                      <tr key={a.id} data-selected={isSelected} data-testid="article-row">
                        <td>
                          <input
                            type="checkbox"
                            className={styles.check}
                            aria-label={a.status === 'archived' ? `“${a.title}” is already archived` : `Select “${a.title}”`}
                            checked={isSelected}
                            disabled={a.status === 'archived'}
                            onChange={(e) =>
                              setSelected((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(a.id);
                                else next.delete(a.id);
                                return next;
                              })
                            }
                          />
                        </td>
                        <td>
                          <CoverThumb media={cover} />
                        </td>
                        <td>
                          <div className={styles.titleCell}>
                            <Link href={`/blogs/articles/${a.id}`} className={styles.titleLink}>
                              {a.title}
                            </Link>
                            <span className={styles.slug}>/{a.slug}</span>
                            <span className={styles.badges}>
                              <KindBadge kind={a.kind} />
                              {a.featured && a.status === 'published' && <FeaturedBadge />}
                            </span>
                          </div>
                        </td>
                        <td className={cat === UNCATEGORIZED_LABEL ? styles.uncategorized : undefined}>{cat}</td>
                        <td>{a.author || '—'}</td>
                        <td>
                          <StatusBadge status={a.status} />
                        </td>
                        <td>
                          <time dateTime={a.updatedAt}>{formatShortDate(a.updatedAt)}</time>
                        </td>
                        <td>
                          <div className={styles.actions}>
                            <ButtonLink size="sm" href={`/blogs/articles/${a.id}`} icon={<Pencil aria-hidden="true" />}>
                              Edit<span className="visually-hidden"> “{a.title}”</span>
                            </ButtonLink>
                            <ButtonLink size="sm" variant="ghost" href={`/blogs/articles/${a.id}/preview`} icon={<Eye aria-hidden="true" />}>
                              Preview<span className="visually-hidden"> “{a.title}”</span>
                            </ButtonLink>
                            <ActionMenu label={`More actions for “${a.title}”`} items={menuFor(a)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} label="articles" />
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={pending?.kind === 'delete'}
        title="Delete this article?"
        confirmLabel="Delete article"
        tone="danger"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (pending?.kind !== 'delete') return;
          const title = pending.article.title;
          await repository.deleteArticle(pending.article.id, actor);
          setSelected((prev) => {
            const next = new Set(prev);
            next.delete(pending.article.id);
            return next;
          });
          notify(`Deleted “${title}”.`);
          window.setTimeout(() => searchRef.current?.focus(), 0);
        }}
      >
        {pending?.kind === 'delete' && (
          <p>
            “{pending.article.title}” will be permanently removed{IS_DEMO ? ' from this demo workspace' : ''}. This can’t be undone. To keep
            it out of view instead, archive it.
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === 'unpublish'}
        title="Unpublish this article?"
        confirmLabel="Unpublish"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (pending?.kind !== 'unpublish') return;
          await repository.unpublishArticle(pending.article.id, actor);
          notify(`Unpublished “${pending.article.title}”. It is now a draft.`);
        }}
      >
        {pending?.kind === 'unpublish' && (
          <p>
            “{pending.article.title}” will move back to drafts{pending.article.featured ? ' and will no longer be the featured article' : ''}.
            {IS_DEMO ? ' In Phase 1 this changes the demo only; the live website is not affected.' : ' It stops being public.'}
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === 'bulk-archive'}
        title={`Archive ${pending?.kind === 'bulk-archive' ? pending.ids.length : 0} articles?`}
        confirmLabel="Archive selected"
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (pending?.kind !== 'bulk-archive') return;
          const count = await repository.archiveArticles(pending.ids, actor);
          setSelected(new Set());
          notify(`Archived ${count} article${count === 1 ? '' : 's'}.`);
        }}
      >
        <p>Archived articles are hidden from the blog but kept here. You can restore any of them to drafts later.</p>
      </ConfirmDialog>
    </>
  );

}
