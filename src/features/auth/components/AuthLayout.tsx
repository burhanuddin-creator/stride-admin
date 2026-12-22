import { CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { IS_DEMO } from '@/config/app';
import styles from './AuthLayout.module.css';

export const authStyles = styles;

/** Split layout for sign-in screens: brand panel (desktop) and the form column. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <aside className={styles.brandPanel} aria-label="About this admin">
        <img src="/brand/logo-lockup-light.webp" alt="Stride Physical Therapy" width={758} height={240} />
        <div>
          <p className={styles.eyebrow}>Content admin</p>
          <p className={styles.brandTitle}>Write, review and publish Stride articles in one calm place.</p>
          <p className={styles.brandText}>Blogs are the first module. Services, team profiles and more can be added to this workspace later.</p>
        </div>
        {IS_DEMO ? <DemoNotes /> : <AccountNotes />}
      </aside>
      <main className={styles.formPanel}>{children}</main>
    </div>
  );
}

function AccountNotes() {
  return (
    <ul className={styles.demoList}>
      <li>
        <h2>Stride team accounts</h2>
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Accounts are created by invitation only. Your role decides what you can change.
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Changes are saved on the Stride server. Published articles are available to the website.
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Never enter patient information in articles or image details.
      </li>
    </ul>
  );
}

function DemoNotes() {
  return (
    <ul className={styles.demoList}>
      <li>
        <h2>This is a Phase 1 UI demonstration</h2>
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Sign-in and roles are simulated — there are no real accounts yet.
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Invitations and password resets do not send email.
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Publishing never changes the live website. Changes stay in this browser.
      </li>
      <li>
        <CheckCircle2 aria-hidden="true" />
        Please don’t enter real passwords or patient information.
      </li>
    </ul>
  );
}
