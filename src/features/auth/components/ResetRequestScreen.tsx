'use client';

import { ArrowLeft, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field, formStyles } from '@/components/ui/Field';
import { EMAIL_PATTERN } from '@/features/people/model';
import { AuthLayout, authStyles as styles } from './AuthLayout';

export function ResetRequestScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitted, setSubmitted] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim()) return setError('Enter your email address.');
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter an email address like name@example.com.');
    setError(undefined);
    setSubmitted(true);
    window.setTimeout(() => resultRef.current?.focus(), 0);
  };

  return (
    <AuthLayout>
      <div className={styles.card}>
        <img className={styles.mobileLogo} src="/brand/logo-lockup.webp" alt="Stride Physical Therapy" width={758} height={240} />
        <div>
          <h1 className={styles.cardTitle}>Reset your password</h1>
          <p className={styles.cardIntro}>Enter the email address for your Stride Admin account.</p>
        </div>

        {submitted ? (
          <div ref={resultRef} tabIndex={-1}>
            <Alert tone="info" title="Demo only — no email was sent" live>
              <p>
                In the live system, if an account exists for that address, it would receive a link to choose a new
                password. Password resets will be handled by the Stride server in Phase 2.
              </p>
            </Alert>
          </div>
        ) : (
          <form className={styles.form} onSubmit={onSubmit} noValidate aria-label="Request a password reset">
            <Field id="reset-email" label="Email address" error={error}>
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
            <Button type="submit" variant="primary" icon={<MailCheck aria-hidden="true" />}>
              Request reset link
            </Button>
          </form>
        )}

        <Link href="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <ArrowLeft aria-hidden="true" width={16} height={16} />
          Back to sign in
        </Link>
        <p className={styles.footnote}>Phase 1 UI demonstration. No emails are sent and nothing is stored.</p>
      </div>
    </AuthLayout>
  );
}
