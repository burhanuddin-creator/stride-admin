import type { Metadata } from 'next';
import { AcceptInvitationScreen } from '@/features/auth/components/AcceptInvitationScreen';

export const metadata: Metadata = { title: 'Accept invitation', referrer: 'no-referrer' };

export default function Page() {
  return <AcceptInvitationScreen />;
}
