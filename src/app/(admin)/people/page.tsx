import type { Metadata } from 'next';
import { PeopleScreen } from '@/features/people/components/PeopleScreen';

export const metadata: Metadata = { title: 'People & access' };

export default function Page() {
  return <PeopleScreen />;
}
