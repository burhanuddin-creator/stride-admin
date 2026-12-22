'use client';

import { UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { LoadingState } from '@/components/ui/States';
import { DataError, errorMessage } from '@/data/errors';
import { useBackend } from '@/data/WorkspaceProvider';
import { ROLE_LABELS, type Role } from '@/features/people/model';
import { useSession, type Me } from '../SessionProvider';
import { AuthLayout, authStyles as styles } from './AuthLayout';
import { PasswordFields, checkNewPassword, takeTokenFromUrl } from './PasswordFields';

type Invitation = { name: string; email: string; role: Role };
type State = { status: 'checking' } | { status: 'invalid'; message: string } | { status: 'ready'; invitation: Invitation };

/** /accept-invitation?token=… — the link from an invitation email (single use, expires after 72 hours). */
export function AcceptInvitationScreen() {
  const backend = useBackend();
  const { acceptSignedIn } = useSession();
  const router = useRouter();
  const [token, setToken] = useState('');
  const [state, setState] = useState<State>({ status: 'checking' });
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmation?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const failureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!backend) return;
    const value = takeTokenFromUrl();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the token is read once from the address bar after hydration
    setToken(value);
    if (!value) {
      setState({ status: 'invalid', message: 'This link is incomplete. Open the link from your invitation email again.' });
      return;
    }
    backend.api
      .get<{ data: Invitation }>('/invitations/check', { query: { token: value }, quietUnauthenticated: true })
      .then(({ data }) => setState({ status: 'ready', invitation: data }))
      .catch((e: unknown) => setState({ status: 'invalid', message: errorMessage(e) }));
  }, [backend]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !backend) return;
    const local = checkNewPassword(password, confirmation);
    setErrors(local);
    setFailure(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const result = await backend.api.post<{ data: Me; csrfToken: string }>('/invitations/accept', {
        json: { token, password, password_confirmation: confirmation },
        quietUnauthenticated: true,
      });
      acceptSignedIn(result.data, result.csrfToken);
      router.replace('/overview');
    } catch (e) {
      if (e instanceof DataError && e.fieldErrors?.password) setErrors({ password: e.fieldErrors.password });
      else setFailure(e instanceof DataError && e.fieldErrors?.token ? e.fieldErrors.token : errorMessage(e));
      window.setTimeout(() => failureRef.current?.focus(), 0);
    } finally {
      setPassword('');
      setConfirmation('');
      setBusy(false);
    }
  };

  let content;
  if (!backend) content = <Alert tone="info">Invitations aren’t available in the demo.</Alert>;
  else if (state.status === 'checking') content = <LoadingState label="Checking your invitation…" lines={2} />;
  else if (state.status === 'invalid')
    content = (
      <Alert tone="error" title="This invitation can’t be used" live>
        {state.message} Ask an administrator to send a new invitation.
      </Alert>
    );
  else
    content = (
      <form className={styles.form} onSubmit={submit} noValidate aria-label="Accept invitation">
        <p className={styles.cardIntro} style={{ margin: 0 }}>
          Welcome, <strong>{state.invitation.name}</strong>. You’ll sign in as <strong>{state.invitation.email}</strong> with the{' '}
          {ROLE_LABELS[state.invitation.role]} role.
        </p>
        {failure && (
          <div ref={failureRef} tabIndex={-1}>
            <Alert tone="error" live>
              {failure}
            </Alert>
          </div>
        )}
        <PasswordFields password={password} confirmation={confirmation} onPassword={setPassword} onConfirmation={setConfirmation} errors={errors} />
        <Button type="submit" variant="primary" busy={busy} icon={<UserCheck aria-hidden="true" />}>
          Set password and sign in
        </Button>
      </form>
    );

  return (
    <AuthLayout>
      <div className={styles.card}>
        <img className={styles.mobileLogo} src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
        <div>
          <h1 className={styles.cardTitle}>Join Stride Admin</h1>
          <p className={styles.cardIntro}>Choose a password to activate your account.</p>
        </div>
        {content}
        <Link href="/login" style={{ fontWeight: 600 }}>
          Already have an account? Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
