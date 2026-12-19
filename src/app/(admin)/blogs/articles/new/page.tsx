import type { Metadata } from 'next';
import { ArticleEditorScreen } from '@/features/blogs/components/ArticleEditorScreen';

export const metadata: Metadata = { title: 'New article' };

export default function Page() {
  return <ArticleEditorScreen articleId={null} />;
}
