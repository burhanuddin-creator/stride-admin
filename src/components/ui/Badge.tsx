import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Misc.module.css';

export type BadgeTone = 'neutral' | 'teal' | 'clay' | 'success' | 'warning' | 'outline';

export function Badge({ tone = 'neutral', icon, children, className }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn(styles.badge, styles[tone], className)}>
      {icon}
      {children}
    </span>
  );
}
