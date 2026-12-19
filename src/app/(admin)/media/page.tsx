import type { Metadata } from 'next';
import { MediaLibraryScreen } from '@/features/media/components/MediaLibraryScreen';

export const metadata: Metadata = { title: 'Media library' };

export default function Page() {
  return <MediaLibraryScreen />;
}
