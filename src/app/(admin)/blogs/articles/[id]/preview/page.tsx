import type { Metadata } from 'next';
import { ArticlePreviewScreen } from '@/features/blogs/components/ArticlePreviewScreen';

export const metadata: Metadata = { title: 'Article preview' };

export default async function Page({ params }: PageProps<'/blogs/articles/[id]/preview'>) {
  const { id } = await params;
  return <ArticlePreviewScreen articleId={id} />;
}
