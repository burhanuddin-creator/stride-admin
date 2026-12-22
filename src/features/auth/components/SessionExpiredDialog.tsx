'use client';

import { LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import { DataError, errorMessage } from '@/data/errors';
import { useSession } from '../SessionProvider';

/**
 * Shown over the current page when the server says the session has ended (expired, signed out in another tab, password
 * changed). The page underneath stays mounted, so text in the editor is kept: after signing in, save again.
 */
export function SessionExpiredDialog({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const { signIn } = useSession();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!password) return setError('Enter your password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof DataError && e.code === 'validation' ? 'The password is incorrect.' : errorMessage(e));
    } finally {
      setPassword('');
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => undefined}
      dismissDisabled
      role="alertdialog"
      title="Sign in again to continue"
      description="Your session ended, so the last change wasn’t saved. Anything you typed is still on this page — sign in, then save again."
      footer={
        <>
          <Button onClick={onSignOut} disabled={busy}>
            Sign out
          </Button>
          <Button variant="primary" type="submit" form="reauth-form" busy={busy} icon={<LogIn aria-hidden="true" />}>
            Sign in
          </Button>
        </>
      }
    >
      <form id="reauth-form" noValidate onSubmit={submit} style={{ display: 'grid', gap: 'var(--space-4)' }}>
        {error && (
          <Alert tone="error" live>
            {error}
          </Alert>
        )}
        <p className={formStyles.hint} style={{ margin: 0 }}>
          Signed in as <strong>{email}</strong>
        </p>
        <Field id="reauth-password" label="Password">
          {(control) => (
            <input
              {...control}
              data-autofocus
              className={formStyles.control}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
