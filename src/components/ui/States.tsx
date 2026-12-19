import { AlertTriangle, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Misc.module.css';

export function EmptyState({
  icon = <Inbox aria-hidden="true" />,
  title,
  children,
  actions,
  headingLevel = 3,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={styles.state}>
      <span className={styles.stateIcon}>{icon}</span>
      <Heading className={styles.stateTitle}>{title}</Heading>
      {children && <div className={styles.stateText}>{children}</div>}
      {actions && <div className={styles.stateActions}>{actions}</div>}
    </div>
  );
}

export function ErrorState({ title, children, actions }: { title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div role="alert">
      <EmptyState icon={<AlertTriangle aria-hidden="true" />} title={title} actions={actions}>
        {children}
      </EmptyState>
    </div>
  );
}

export function LoadingState({ label = 'Loading…', lines = 4 }: { label?: string; lines?: number }) {
  return (
    <div className={styles.skeleton} role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.skeletonLine} style={{ width: `${90 - ((i * 17) % 40)}%` }} aria-hidden="true" />
      ))}
    </div>
  );
}
