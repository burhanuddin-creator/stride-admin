'use client';

import { ArrowLeft, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/States';
import { DataError, errorMessage } from '@/data/errors';
import { useBackend } from '@/data/WorkspaceProvider';
import { AuthLayout, authStyles as styles } from './AuthLayout';
import { PasswordFields, checkNewPassword, takeTokenFromUrl } from './PasswordFields';

/** /login/reset/new?token=… — the link from a password-reset email (single use, expires after an hour). */
export function ResetPasswordScreen() {
  const backend = useBackend();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the token is read once from the address bar after hydration
    setToken(takeTokenFromUrl());
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !backend || !token) return;
    const local = checkNewPassword(password, confirmation);
    setErrors(local);
    setFailure(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await backend.api.post('/reset-password', {
        json: { token, password, password_confirmation: confirmation },
        quietUnauthenticated: true,
      });
      setDone(true);
    } catch (e) {
      if (e instanceof DataError && e.code === 'validation' && e.fieldErrors?.password) setErrors({ password: e.fieldErrors.password });
      else setFailure(e instanceof DataError && e.fieldErrors?.token ? e.fieldErrors.token : errorMessage(e));
    } finally {
      setPassword('');
      setConfirmation('');
      setBusy(false);
      window.setTimeout(() => resultRef.current?.focus(), 0);
    }
  };

  let content;
  if (!backend) content = <Alert tone="info">Password resets aren’t available in the demo.</Alert>;
  else if (token === null) content = <LoadingState label="Opening the link…" lines={2} />;
  else if (!token)
    content = (
      <Alert tone="error" title="This link is incomplete">
        Open the link from your email again, or request a new one.
      </Alert>
    );
  else if (done)
    content = (
      <div ref={resultRef} tabIndex={-1}>
        <Alert tone="success" title="Password changed" live>
          Sign in with your new password. Any other signed-in sessions have ended.
        </Alert>
      </div>
    );
  else
    content = (
      <form className={styles.form} onSubmit={submit} noValidate aria-label="Choose a new password">
        {failure && (
          <div ref={resultRef} tabIndex={-1}>
            <Alert tone="error" live>
              {failure} <Link href="/login/reset">Request a new link</Link>
            </Alert>
          </div>
        )}
        <PasswordFields password={password} confirmation={confirmation} onPassword={setPassword} onConfirmation={setConfirmation} errors={errors} />
        <Button type="submit" variant="primary" busy={busy} icon={<KeyRound aria-hidden="true" />}>
          Change password
        </Button>
      </form>
    );

  return (
    <AuthLayout>
      <div className={styles.card}>
        <img className={styles.mobileLogo} src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
        <div>
          <h1 className={styles.cardTitle}>Choose a new password</h1>
          <p className={styles.cardIntro}>For your Stride Admin account.</p>
        </div>
        {content}
        <Link href="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <ArrowLeft aria-hidden="true" width={16} height={16} />
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
