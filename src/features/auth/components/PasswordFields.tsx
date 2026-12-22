'use client';

import { Field, formStyles } from '@/components/ui/Field';

export const PASSWORD_MIN_LENGTH = 12;

/** Same rules as the server (which checks again): length, at least one letter and one number, both entries match. */
export function checkNewPassword(password: string, confirmation: string): { password?: string; confirmation?: string } {
  if (!password) return { password: 'Choose a password.' };
  if (password.length < PASSWORD_MIN_LENGTH) return { password: `Use at least ${PASSWORD_MIN_LENGTH} characters.` };
  if (!/\p{L}/u.test(password)) return { password: 'Include at least one letter.' };
  if (!/\d/.test(password)) return { password: 'Include at least one number.' };
  if (password !== confirmation) return { confirmation: 'The passwords don’t match.' };
  return {};
}

export function PasswordFields({
  password,
  confirmation,
  onPassword,
  onConfirmation,
  errors,
}: {
  password: string;
  confirmation: string;
  onPassword: (v: string) => void;
  onConfirmation: (v: string) => void;
  errors: { password?: string; confirmation?: string };
}) {
  return (
    <>
      <Field
        id="new-password"
        label="New password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters, with letters and numbers. A short sentence works well.`}
        error={errors.password}
      >
        {(control) => (
          <input
            {...control}
            data-autofocus
            className={formStyles.control}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => onPassword(e.target.value)}
          />
        )}
      </Field>
      <Field id="new-password-confirm" label="Repeat the new password" error={errors.confirmation}>
        {(control) => (
          <input
            {...control}
            className={formStyles.control}
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => onConfirmation(e.target.value)}
          />
        )}
      </Field>
    </>
  );
}

/** Reads ?token= once and removes it from the address bar (keeps it out of history and referrers). */
let takenToken: { path: string; token: string } | null = null;

/**
 * Reads the single-use token from the address bar and removes it from there (so it is not kept in history or sent as
 * a Referer). Safe to call more than once for the same page — React runs effects twice in development, and a second
 * call must not replace the token with an empty one.
 */
export function takeTokenFromUrl(): string {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('token') ?? '';
  if (token) {
    takenToken = { path: url.pathname, token };
    url.searchParams.delete('token');
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
    return token;
  }
  return takenToken?.path === url.pathname ? takenToken.token : '';
}
