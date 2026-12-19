'use client';

import { ExternalLink, Monitor, Smartphone, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MediaItem } from '@/features/media/model';
import { formatCalendarDate } from '@/lib/dates';
import { sanitizeArticleHtml } from '@/lib/sanitize';
import { checkPublicUrl, hostnameOf } from '@/lib/url';
import type { ArticleDraft } from '../model';
import { KIND_LABELS } from '../model';
import proseStyles from './Prose.module.css';
import styles from './ArticlePreview.module.css';

interface ArticlePreviewProps {
  article: ArticleDraft;
  cover: MediaItem | undefined;
  categoryLabel: string;
  blogName: string;
}

/**
 * A Stride-branded approximation of how an article could look — a local preview, not the public blog
 * implementation (that comes later). Rich text is sanitised before rendering.
 */
export function ArticlePreview({ article, cover, categoryLabel, blogName }: ArticlePreviewProps) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const html = useMemo(() => sanitizeArticleHtml(article.bodyHtml), [article.bodyHtml]);
  const external = article.kind === 'external';
  const link = external ? checkPublicUrl(article.externalUrl) : null;
  const title = article.title.trim() || 'Untitled article';

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <div className={styles.devices} role="group" aria-label="Preview size">
          <button type="button" className={styles.device} aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>
            <Monitor aria-hidden="true" />
            Desktop
          </button>
          <button type="button" className={styles.device} aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>
            <Smartphone aria-hidden="true" />
            Mobile
          </button>
        </div>
        <p className={styles.muted}>Approximate layout. The public blog design will be built in a later phase.</p>
      </div>

      <div className={styles.stage}>
        <article className={styles.frame} data-device={device} aria-label={`Preview of “${title}”`} data-testid="article-preview">
          <p className={styles.localBanner}>
            <TriangleAlert aria-hidden="true" width={14} height={14} />
            Local preview — not published on stridephysical.com
          </p>
          <div className={styles.siteBar}>
            <img src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
            <span className={styles.siteBarNote}>{blogName}</span>
          </div>
          <header className={styles.hero}>
            <div className={styles.heroInner}>
              <p className={styles.eyebrow}>
                <span>{categoryLabel}</span>
                {external && <span>· {KIND_LABELS.external}</span>}
              </p>
              <h2 className={styles.title}>{title}</h2>
              {article.summary && <p className={styles.summary}>{article.summary}</p>}
              <p className={styles.byline}>
                {external && article.externalPublisher ? `From ${article.externalPublisher}` : article.author || 'No author yet'}
                {' · '}
                {article.publishedOn ? formatCalendarDate(article.publishedOn) : 'No publication date'}
              </p>
            </div>
          </header>
          <div className={styles.body}>
            {cover ? (
              <figure className={styles.figure}>
                <img src={cover.src} alt={article.coverAlt} width={cover.width} height={cover.height} />
                {(article.coverCredit || cover.illustrative) && (
                  <figcaption>
                    {article.coverCredit ? `Image: ${article.coverCredit}` : 'Illustration'}
                  </figcaption>
                )}
              </figure>
            ) : (
              <p className={styles.empty}>No cover image selected.</p>
            )}

            {external ? (
              <div className={styles.externalCard}>
                <span className={styles.externalLabel}>External resource</span>
                <p>
                  This resource is published by <strong>{article.externalPublisher || 'the original publisher'}</strong>. Stride
                  shares a short summary and links to the original rather than reproducing the article.
                </p>
                {link?.ok ? (
                  <a className={styles.externalLink} href={link.url.href} target="_blank" rel="noopener noreferrer nofollow">
                    Read on {article.externalPublisher || hostnameOf(link.url.href)}
                    <ExternalLink aria-hidden="true" />
                    <span className="visually-hidden">(opens the publisher’s site in a new tab)</span>
                  </a>
                ) : (
                  <p className={styles.muted}>Publisher link unavailable: add a valid https:// URL to enable it.</p>
                )}
                {link?.ok && <p className={styles.muted}>Opens {hostnameOf(link.url.href)} in a new tab.</p>}
              </div>
            ) : html ? (
              <div className={proseStyles.prose} dangerouslySetInnerHTML={{ __html: html }} />
            ) : (
              <p className={styles.empty}>No article content yet.</p>
            )}

            {article.tags.length > 0 && (
              <ul className={styles.tags} aria-label="Tags">
                {article.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
