'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import styles from './Dialog.module.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl' | 'full';
  /** While true, Escape, the backdrop and the close button do nothing (e.g. while saving). */
  dismissDisabled?: boolean;
  /** CSS selector inside the dialog to focus first. Defaults to [data-autofocus], then the first control. */
  initialFocus?: string;
  role?: 'dialog' | 'alertdialog';
  className?: string;
}

/**
 * Modal dialog on the native <dialog> element: showModal() makes the rest of the page inert (focus stays inside),
 * Escape closes it, and focus returns to the element that opened it.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissDisabled,
  initialFocus,
  role = 'dialog',
  className,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  const dismissRef = useRef(dismissDisabled);
  useEffect(() => {
    onCloseRef.current = onClose;
    dismissRef.current = dismissDisabled;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      const target =
        (initialFocus && dialog.querySelector<HTMLElement>(initialFocus)) ||
        dialog.querySelector<HTMLElement>('[data-autofocus]') ||
        dialog.querySelector('[data-dialog-body]')?.querySelector<HTMLElement>(FOCUSABLE) ||
        dialog.querySelector('[data-dialog-footer]')?.querySelector<HTMLElement>(FOCUSABLE) ||
        dialog.querySelector<HTMLElement>(FOCUSABLE);
      target?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      const back = returnFocus.current;
      if (back && back.isConnected) back.focus();
      returnFocus.current = null;
    }
  }, [open, initialFocus]);

  // Restore focus if the dialog unmounts while open (e.g. its row was deleted).
  useEffect(
    () => () => {
      const back = returnFocus.current;
      if (back && back.isConnected) back.focus();
    },
    [],
  );

  return (
    <dialog
      ref={ref}
      className={cn(styles.dialog, size !== 'md' && styles[size], className)}
      role={role === 'alertdialog' ? 'alertdialog' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(event) => {
        // Escape key.
        event.preventDefault();
        if (!dismissRef.current) onCloseRef.current();
      }}
      onClick={(event) => {
        // A click on the backdrop targets the <dialog> element itself.
        if (event.target === ref.current && !dismissRef.current) onCloseRef.current();
      }}
    >
      {open && (
        <>
          <div className={styles.header}>
            <div>
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
              {description && (
                <p id={descId} className={styles.description}>
                  {description}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={<X aria-hidden="true" />}
              aria-label="Close dialog"
              onClick={onClose}
              disabled={dismissDisabled}
            />
          </div>
          {children && (
            <div className={styles.body} data-dialog-body>
              {children}
            </div>
          )}
          {footer && (
            <div className={styles.footer} data-dialog-footer>
              {footer}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
