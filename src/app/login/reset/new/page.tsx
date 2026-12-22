import type { Metadata } from 'next';
import { ResetPasswordScreen } from '@/features/auth/components/ResetPasswordScreen';

export const metadata: Metadata = { title: 'Choose a new password', referrer: 'no-referrer' };

export default function Page() {
  return <ResetPasswordScreen />;
}
