'use client';

import { FileQuestion } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/States';
import { useWorkspaceData } from '@/data/WorkspaceProvider';
import { ArticleEditor } from './ArticleEditor';
import { IS_DEMO } from '@/config/app';

export function ArticleNotFound() {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Blogs' }, { label: 'All articles', href: '/blogs/articles' }, { label: 'Not found' }]}
        title="Article not found"
      />
      <EmptyState
        icon={<FileQuestion aria-hidden="true" />}
        title={IS_DEMO ? 'This article isn’t in the demo workspace' : 'This article doesn’t exist'}
        actions={<ButtonLink href="/blogs/articles" variant="primary">Back to all articles</ButtonLink>}
      >
        {IS_DEMO ? 'It may have been deleted, or the demo workspace was reset.' : 'It may have been deleted by someone else.'}
      </EmptyState>
    </>
  );
}

export function ArticleEditorScreen({ articleId }: { articleId: string | null }) {
  const { articles } = useWorkspaceData();
  if (!articleId) return <ArticleEditor key="new" article={null} />;
  const article = articles.find((a) => a.id === articleId);
  if (!article) return <ArticleNotFound />;
  return <ArticleEditor key={article.id} article={article} />;
}
