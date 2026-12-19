'use client';

import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import styles from './Misc.module.css';

type Tone = 'success' | 'error';
interface ToastItem {
  id: number;
  tone: Tone;
  message: string;
}

const ToastContext = createContext<((message: string, tone?: Tone) => void) | null>(null);

/** Short confirmations announced politely; errors are announced assertively and stay longer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const notify = useCallback(
    (message: string, tone: Tone = 'success') => {
      const id = next.current++;
      setItems((list) => [...list.slice(-2), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 9000 : 5000);
    },
    [dismiss],
  );

  const value = useMemo(() => notify, [notify]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" role="status" className="visually-hidden">
        {items.filter((t) => t.tone === 'success').map((t) => (
          <p key={t.id}>{t.message}</p>
        ))}
      </div>
      <div aria-live="assertive" role="alert" className="visually-hidden">
        {items.filter((t) => t.tone === 'error').map((t) => (
          <p key={t.id}>{t.message}</p>
        ))}
      </div>
      <ul className={styles.toasts} aria-hidden="true" data-testid="toasts">
        {items.map((t) => (
          <li key={t.id} className={styles.toast} data-tone={t.tone}>
            {t.tone === 'error' ? <AlertCircle /> : <CheckCircle2 />}
            <span className={styles.toastText}>{t.message}</span>
            <button type="button" className={styles.toastClose} tabIndex={-1} onClick={() => dismiss(t.id)}>
              <X width={16} height={16} />
            </button>
          </li>
        ))}
      </ul>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error('useToast must be used inside <ToastProvider>.');
  return notify;
}
