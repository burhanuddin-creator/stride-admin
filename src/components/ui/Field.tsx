import { AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Form.module.css';

export const formStyles = styles;

export interface ControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface FieldProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  /** Shows "n / max" under the control. */
  count?: { value: number; max: number };
  children: (control: ControlProps) => ReactNode;
}

/** Label, hint, error and character count wired to one control with aria-describedby / aria-invalid. */
export function Field({ id, label, hint, error, optional, count, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const countId = count ? `${id}-count` : undefined;
  const describedBy = [errorId, hintId, countId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={styles.field} data-field={id}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {optional && <span className={styles.optional}> (optional)</span>}
      </label>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {(error || count) && (
        <div className={styles.metaRow}>
          {error ? (
            <p id={errorId} className={styles.error}>
              <AlertCircle aria-hidden="true" />
              {error}
            </p>
          ) : (
            <span />
          )}
          {count && (
            <span id={countId} className={styles.count} data-over={count.value > count.max}>
              {count.value} / {count.max}
              <span className="visually-hidden"> characters</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function Checkbox({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const descId = description ? `${id}-desc` : undefined;
  return (
    <div className={styles.checkbox}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={descId}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={styles.checkboxText}>
        <label htmlFor={id} className={styles.checkboxLabel}>
          {label}
        </label>
        {description && (
          <span id={descId} className={styles.hint}>
            {description}
          </span>
        )}
      </span>
    </div>
  );
}
