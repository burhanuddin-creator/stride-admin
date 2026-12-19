import type { Metadata } from 'next';
import { ResetRequestScreen } from '@/features/auth/components/ResetRequestScreen';

export const metadata: Metadata = { title: 'Reset password' };

export default function Page() {
  return <ResetRequestScreen />;
}
