'use client';

import { Eye, EyeOff, PenLine, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, formStyles } from '@/components/ui/Field';
import { EMAIL_PATTERN, type Role } from '@/features/people/model';
import { useSession } from '../SessionProvider';
import { AuthLayout, authStyles as styles } from './AuthLayout';

/** Only same-app paths are accepted as a post-sign-in destination (no open redirects). */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/overview';
}

export function LoginScreen() {
  const router = useRouter();
  const { session, signInAsDemo } = useSession();
  const [email, setEmail] = useState('');
  // The password lives only in this component's memory and is cleared on submit. It is never stored or sent.
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (session.status === 'signed-in') router.replace(safeNext());
  }, [session.status, router]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = 'Enter an email address like name@example.com.';
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setPassword('');
    if (Object.keys(next).length) {
      setNotice(null);
      const first = next.email ? 'login-email' : 'login-password';
      document.getElementById(first)?.focus();
      return;
    }
    // Never accept credentials in Phase 1: there is no account system to check them against.
    setNotice(
      'Real sign-in isn’t available in this demonstration, so these details were not checked or saved. Secure accounts arrive in Phase 2, when the admin connects to the Stride server. Use a demo entry below to explore.',
    );
    window.setTimeout(() => noticeRef.current?.focus(), 0);
  };

  const enterDemo = (role: Role) => {
    const error = signInAsDemo(role);
    setDemoError(error);
    if (!error) router.replace(safeNext());
  };

  return (
    <AuthLayout>
      <div className={styles.card}>
        <img className={styles.mobileLogo} src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
        <div>
          <h1 className={styles.cardTitle}>Sign in to Stride Admin</h1>
          <p className={styles.cardIntro}>
            For the Stride team only. Accounts are created by an administrator — there is no public registration.
          </p>
        </div>

        {notice && (
          <div ref={noticeRef} tabIndex={-1}>
            <Alert tone="warning" title="Sign-in is simulated in Phase 1" live>
              {notice}
            </Alert>
          </div>
        )}

        <form className={styles.form} onSubmit={onSubmit} noValidate aria-label="Sign in">
          <Field id="login-email" label="Email address" error={errors.email}>
            {(control) => (
              <input
                {...control}
                className={formStyles.control}
                type="email"
                autoComplete="off"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Field id="login-password" label="Password" error={errors.password}>
            {(control) => (
              <div className={styles.passwordWrap}>
                <input
                  {...control}
                  className={formStyles.control}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="off"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className={styles.toggle}
                  icon={showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  aria-pressed={showPassword}
                  aria-controls="login-password"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                  <span className="visually-hidden"> password</span>
                </Button>
              </div>
            )}
          </Field>
          <div className={styles.rowBetween}>
            <Link href="/login/reset">Forgot password?</Link>
          </div>
          <Button type="submit" variant="primary">
            Sign in
          </Button>
        </form>

        <p className={styles.divider}>Or explore the demo</p>

        <div className={styles.demoButtons}>
          <button type="button" className={styles.demoButton} disabled={session.status === 'loading'} onClick={() => enterDemo('administrator')}>
            <span className={styles.demoIcon} aria-hidden="true">
              <ShieldCheck />
            </span>
            <span className={styles.demoText}>
              <span className={styles.demoTitle}>Administrator demo</span>
              <span className={styles.demoDesc}>All content, team management and workspace settings.</span>
            </span>
          </button>
          <button type="button" className={styles.demoButton} disabled={session.status === 'loading'} onClick={() => enterDemo('editor')}>
            <span className={styles.demoIcon} data-tone="clay" aria-hidden="true">
              <PenLine />
            </span>
            <span className={styles.demoText}>
              <span className={styles.demoTitle}>Client editor demo</span>
              <span className={styles.demoDesc}>Articles, categories and media — no team management.</span>
            </span>
          </button>
          {demoError && (
            <Alert tone="error" live>
              {demoError}
            </Alert>
          )}
        </div>

        <p className={styles.footnote}>
          Phase 1 UI demonstration. Sign-in and roles are simulated and are not security. Actual authentication, with
          permissions enforced by the Stride server, comes in Phase 2.
        </p>
      </div>
    </AuthLayout>
  );
}
