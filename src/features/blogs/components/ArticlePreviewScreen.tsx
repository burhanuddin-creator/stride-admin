'use client';

import { Pencil } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useWorkspaceData } from '@/data/WorkspaceProvider';
import { categoryName, draftOf } from '../model';
import { ArticleNotFound } from './ArticleEditorScreen';
import { ArticlePreview } from './ArticlePreview';
import { StatusBadge } from './ArticleBits';

export function ArticlePreviewScreen({ articleId }: { articleId: string }) {
  const data = useWorkspaceData();
  const article = data.articles.find((a) => a.id === articleId);
  if (!article) return <ArticleNotFound />;
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: 'Overview', href: '/overview' },
          { label: 'Blogs' },
          { label: 'All articles', href: '/blogs/articles' },
          { label: article.title, href: `/blogs/articles/${article.id}` },
          { label: 'Preview' },
        ]}
        title={`Preview: ${article.title}`}
        description="The last saved version, shown locally. Nothing here is published on the live website."
        meta={
          <div style={{ marginTop: 'var(--space-3)' }}>
            <StatusBadge status={article.status} />
          </div>
        }
        actions={
          <ButtonLink href={`/blogs/articles/${article.id}`} variant="primary" icon={<Pencil aria-hidden="true" />}>
            Edit article
          </ButtonLink>
        }
      />
      <ArticlePreview
        article={draftOf(article)}
        cover={data.media.find((m) => m.id === article.coverMediaId)}
        categoryLabel={categoryName(data.categories, article.categoryId)}
        blogName={data.settings.blogName}
      />
    </>
  );
}
