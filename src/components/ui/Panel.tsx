import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Misc.module.css';

export function Panel({
  title,
  titleId,
  actions,
  children,
  className,
  bodyClassName,
  flush,
  as: Tag = 'section',
}: {
  title?: ReactNode;
  titleId?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** No body padding (tables, lists). */
  flush?: boolean;
  as?: 'section' | 'div';
}) {
  return (
    <Tag className={cn(styles.panel, className)} aria-labelledby={title && titleId ? titleId : undefined}>
      {(title || actions) && (
        <div className={styles.panelHeader}>
          {title && (
            <h2 id={titleId} className={styles.panelTitle}>
              {title}
            </h2>
          )}
          {actions}
        </div>
      )}
      <div className={cn(!flush && styles.panelBody, bodyClassName)}>{children}</div>
    </Tag>
  );
}
