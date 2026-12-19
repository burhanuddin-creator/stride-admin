import type { Metadata } from 'next';
import { CategoriesScreen } from '@/features/blogs/components/CategoriesScreen';

export const metadata: Metadata = { title: 'Categories' };

export default function Page() {
  return <CategoriesScreen />;
}
