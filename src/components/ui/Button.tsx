import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';

interface CommonProps {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  /** Icon-only buttons must still have an accessible name (aria-label). */
  iconOnly?: boolean;
}

function classes({ variant = 'secondary', size = 'md', iconOnly }: CommonProps, extra?: string) {
  return cn(styles.button, styles[variant], size === 'sm' && styles.sm, iconOnly && styles.iconOnly, extra);
}

export function Button({
  variant,
  size,
  icon,
  iconOnly,
  busy,
  children,
  className,
  type = 'button',
  disabled,
  ...rest
}: CommonProps & ComponentProps<'button'> & { busy?: boolean }) {
  return (
    <button
      type={type}
      className={classes({ variant, size, iconOnly }, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <span className={styles.spinner} aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  icon,
  iconOnly,
  children,
  className,
  ...rest
}: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={classes({ variant, size, iconOnly }, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
