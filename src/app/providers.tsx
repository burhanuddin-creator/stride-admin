'use client';

import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/ui/Toast';
import { WorkspaceProvider } from '@/data/WorkspaceProvider';
import { SessionProvider } from '@/features/auth/SessionProvider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <SessionProvider>
        <ToastProvider>{children}</ToastProvider>
      </SessionProvider>
    </WorkspaceProvider>
  );
}
