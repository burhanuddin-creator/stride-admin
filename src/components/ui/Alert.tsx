import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Alert.module.css';

const ICONS = { info: Info, warning: AlertTriangle, error: AlertCircle, success: CheckCircle2 };

export function Alert({
  tone = 'info',
  title,
  children,
  live,
  className,
  id,
}: {
  tone?: keyof typeof ICONS;
  title?: ReactNode;
  children?: ReactNode;
  /** Announce when it appears (errors: assertive; others: polite). */
  live?: boolean;
  className?: string;
  id?: string;
}) {
  const Icon = ICONS[tone];
  const role = live ? (tone === 'error' ? 'alert' : 'status') : undefined;
  return (
    <div id={id} className={cn(styles.alert, styles[tone], className)} role={role}>
      <Icon aria-hidden="true" />
      <div className={styles.content}>
        {title && <p className={styles.title}>{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
