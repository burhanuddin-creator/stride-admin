'use client';

import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/data/errors';
import { Alert } from './Alert';
import { Button } from './Button';
import { Dialog } from './Dialog';

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  /** May reject; the error is shown in the dialog and it stays open. */
  onConfirm: () => Promise<unknown> | unknown;
  onClose: () => void;
}

/** Confirmation for consequential actions. Focus starts on Cancel so Enter never confirms by accident. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setError(null);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      role="alertdialog"
      dismissDisabled={busy}
      initialFocus="[data-cancel]"
      footer={
        <>
          <Button data-cancel onClick={close} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            busy={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm();
                setBusy(false);
                onClose();
              } catch (e) {
                setBusy(false);
                setError(errorMessage(e));
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
        {children}
        {error && (
          <Alert tone="error" live>
            {error}
          </Alert>
        )}
      </div>
    </Dialog>
  );
}
