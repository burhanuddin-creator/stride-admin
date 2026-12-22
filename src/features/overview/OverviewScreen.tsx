'use client';

import { CheckSquare, Clock, Plus, Star } from 'lucide-react';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyState } from '@/components/ui/States';
import { useWorkspaceData } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { CoverThumb, KindBadge, StatusBadge } from '@/features/blogs/components/ArticleBits';
import { categoryName } from '@/features/blogs/model';
import { formatCalendarDate, formatDateTime, formatRelative, formatShortDate } from '@/lib/dates';
import styles from './OverviewScreen.module.css';
import { IS_DEMO } from '@/config/app';

const CHECKLIST = [
  'A clear title and a short summary that says who the article is for.',
  'A category, the author and a publication date (today or earlier).',
  'A cover image with a description of what it shows, plus its credit.',
  'For external resources: the publisher’s name, the full https:// link and an approved summary — never the full text.',
  'Headings in order (Heading 2, then Heading 3) and descriptive link text.',
  'Preview on desktop and mobile before publishing.',
];

export function OverviewScreen() {
  const data = useWorkspaceData();
  const { person } = useCurrentUser();
  const { articles, categories, media, activity } = data;

  const published = articles.filter((a) => a.status === 'published').length;
  const drafts = articles.filter((a) => a.status === 'draft').length;
  const featured = articles.find((a) => a.status === 'published' && a.featured);
  const featuredCover = featured ? media.find((m) => m.id === featured.coverMediaId) : undefined;
  const recent = [...articles].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const firstName = person.name.split(' ')[0] === 'Demo' ? person.name : person.name.split(' ')[0];

  const stats = [
    { label: 'Total articles', value: articles.length, href: '/blogs/articles', hint: 'All statuses' },
    { label: 'Published', value: published, href: '/blogs/articles?status=published', hint: IS_DEMO ? 'In this demo workspace' : 'Public on the blog feed' },
    { label: 'Drafts', value: drafts, href: '/blogs/articles?status=draft', hint: 'Not yet published' },
    { label: 'Categories', value: categories.length, href: '/blogs/categories', hint: 'Plus Uncategorized' },
  ];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview' }]}
        title={`Welcome, ${firstName}`}
        description={`${data.settings.blogName}: counts below are calculated from the sample articles saved in this browser.`}
        actions={
          <ButtonLink href="/blogs/articles/new" variant="primary" icon={<Plus aria-hidden="true" />}>
            Create article
          </ButtonLink>
        }
      />

      <ul className={styles.stats} aria-label="Article counts">
        {stats.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className={styles.stat}>
              <span className={styles.statLabel}>{s.label}</span>
              <span className={styles.statValue} data-testid={`stat-${s.label}`}>
                {s.value}
              </span>
              <span className={styles.statHint}>{s.hint}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className={styles.grid}>
        <div className={styles.column}>
          <Panel title="Featured article" titleId="featured-title">
            {featured ? (
              <div className={styles.featured}>
                {featuredCover ? <img src={featuredCover.src} alt="" width={featuredCover.width} height={featuredCover.height} /> : <span />}
                <div className={styles.featuredText}>
                  <div className={styles.row}>
                    <KindBadge kind={featured.kind} />
                  </div>
                  <h3 className={styles.featuredTitle}>{featured.title}</h3>
                  <p className={styles.muted}>
                    {categoryName(categories, featured.categoryId)} · {formatCalendarDate(featured.publishedOn)}
                  </p>
                  <div className={styles.row}>
                    <ButtonLink size="sm" href={`/blogs/articles/${featured.id}`}>
                      Edit<span className="visually-hidden"> {featured.title}</span>
                    </ButtonLink>
                    <ButtonLink size="sm" variant="ghost" href={`/blogs/articles/${featured.id}/preview`}>
                      Preview<span className="visually-hidden"> {featured.title}</span>
                    </ButtonLink>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyState icon={<Star aria-hidden="true" />} title="No featured article">
                Tick “Feature this article” when editing a published article to highlight it. Only one published article
                can be featured at a time.
              </EmptyState>
            )}
          </Panel>

          <Panel
            title="Recently updated"
            titleId="recent-title"
            flush
            actions={<Link href="/blogs/articles">View all articles</Link>}
          >
            {recent.length ? (
              <ul className={styles.list}>
                {recent.map((a) => (
                  <li key={a.id} className={styles.listItem}>
                    <CoverThumb media={media.find((m) => m.id === a.coverMediaId)} />
                    <div className={styles.listMain}>
                      <span className={styles.listTitle}>{a.title}</span>
                      <span className={styles.muted}>
                        Updated {formatShortDate(a.updatedAt)} · {categoryName(categories, a.categoryId)}
                      </span>
                    </div>
                    <StatusBadge status={a.status} />
                    <ButtonLink size="sm" href={`/blogs/articles/${a.id}`}>
                      Edit<span className="visually-hidden"> {a.title}</span>
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No articles yet"
                actions={
                  <ButtonLink href="/blogs/articles/new" variant="primary">
                    Create the first article
                  </ButtonLink>
                }
              />
            )}
          </Panel>
        </div>

        <div className={styles.column}>
          <Panel title="Recent local activity" titleId="activity-title" flush>
            {activity.length ? (
              <ol className={styles.activity}>
                {activity.slice(0, 8).map((entry) => (
                  <li key={entry.id} className={styles.activityItem}>
                    <span>
                      <strong>{entry.actorName}</strong> {entry.action}{' '}
                      {entry.articleId ? <Link href={`/blogs/articles/${entry.articleId}`}>{entry.subjectLabel}</Link> : <em>{entry.subjectLabel}</em>}
                    </span>
                    <time dateTime={entry.at} title={formatDateTime(entry.at)}>
                      {formatRelative(entry.at)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState icon={<Clock aria-hidden="true" />} title="No activity yet">
                Changes you make in this browser — drafts, publishing, uploads — will be listed here.
              </EmptyState>
            )}
          </Panel>

          <Panel title="Publishing checklist" titleId="checklist-title">
            <ul className={styles.checklist}>
              {CHECKLIST.map((item) => (
                <li key={item}>
                  <CheckSquare aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
