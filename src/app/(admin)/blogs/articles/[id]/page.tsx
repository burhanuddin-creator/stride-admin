import type { Metadata } from 'next';
import { ArticleEditorScreen } from '@/features/blogs/components/ArticleEditorScreen';

export const metadata: Metadata = { title: 'Edit article' };

export default async function Page({ params }: PageProps<'/blogs/articles/[id]'>) {
  const { id } = await params;
  return <ArticleEditorScreen articleId={id} />;
}
