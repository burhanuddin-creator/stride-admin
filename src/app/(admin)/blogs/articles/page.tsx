import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/ui/States';
import { ArticlesScreen } from '@/features/blogs/components/ArticlesScreen';

export const metadata: Metadata = { title: 'All articles' };

export default function Page() {
  // ArticlesScreen reads ?status= from the URL.
  return (
    <Suspense fallback={<LoadingState label="Loading articles…" />}>
      <ArticlesScreen />
    </Suspense>
  );
}
