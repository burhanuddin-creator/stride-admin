'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoadingState } from '@/components/ui/States';
import { useSession } from '@/features/auth/SessionProvider';

export function RootRedirect() {
  const { session } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.status === 'signed-in') router.replace('/overview');
    else if (session.status === 'signed-out') router.replace('/login');
  }, [session.status, router]);
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
      <h1 className="visually-hidden">Stride Admin</h1>
      <LoadingState label="Opening Stride Admin…" lines={3} />
    </main>
  );
}
