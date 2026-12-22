'use client';

import { PlugZap, RotateCcw, Save } from 'lucide-react';
import { useState } from 'react';
import { useUnsavedChanges } from '@/components/layout/NavigationGuard';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field, formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { useToast } from '@/components/ui/Toast';
import { APP, IS_DEMO } from '@/config/app';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository, useWorkspace, useWorkspaceData } from '@/data/WorkspaceProvider';
import { can } from '@/features/auth/permissions';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { formatBytes } from '@/features/media/model';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/features/people/model';
import { SETTINGS_LIMITS, type WorkspaceSettings } from '../model';
import styles from './Settings.module.css';
import Link from 'next/link';

function BlogSettingsForm({ initial }: { initial: WorkspaceSettings }) {
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(values) !== baseline;
  useUnsavedChanges(dirty);

  const set = (key: keyof WorkspaceSettings, value: string) => setValues((v) => ({ ...v, [key]: value }));

  const save = async () => {
    setBusy(true);
    setFormError(null);
    try {
      const saved = await repository.updateSettings(values, actor);
      setValues(saved);
      setBaseline(JSON.stringify(saved));
      setErrors({});
      notify('Blog settings saved.');
    } catch (error) {
      if (error instanceof DataError && error.fieldErrors) {
        setErrors(error.fieldErrors);
        const first = Object.keys(error.fieldErrors)[0];
        document.getElementById(`settings-${first}`)?.focus();
      } else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {formError && (
        <Alert tone="error" live>
          {formError}
        </Alert>
      )}
      <Field id="settings-blogName" label="Blog name" error={errors.blogName} count={{ value: values.blogName.length, max: SETTINGS_LIMITS.blogName }}>
        {(control) => <input {...control} className={formStyles.control} value={values.blogName} onChange={(e) => set('blogName', e.target.value)} />}
      </Field>
      <Field
        id="settings-blogIntroduction"
        label="Introduction"
        optional
        hint="A short welcome shown at the top of the blog."
        error={errors.blogIntroduction}
        count={{ value: values.blogIntroduction.length, max: SETTINGS_LIMITS.blogIntroduction }}
      >
        {(control) => (
          <textarea {...control} className={formStyles.control} rows={3} value={values.blogIntroduction} onChange={(e) => set('blogIntroduction', e.target.value)} />
        )}
      </Field>
      <Field id="settings-defaultAuthor" label="Default author for new articles" error={errors.defaultAuthor}>
        {(control) => <input {...control} className={formStyles.control} value={values.defaultAuthor} onChange={(e) => set('defaultAuthor', e.target.value)} />}
      </Field>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" icon={<Save aria-hidden="true" />} busy={busy} disabled={!dirty}>
          Save blog settings
        </Button>
        {dirty && <span className={styles.dirty}>Unsaved changes</span>}
      </div>
    </form>
  );
}

export function SettingsScreen() {
  const data = useWorkspaceData();
  const workspace = useWorkspace();
  const repository = useRepository();
  const { person } = useCurrentUser();
  const notify = useToast();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const isAdmin = can(person.role, 'settings.manage');
  const persistence = workspace.status === 'ready' ? workspace.persistence : null;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Settings' }]}
        title="Settings"
        description={
          IS_DEMO
            ? isAdmin
              ? 'Blog details, your account and the demo workspace.'
              : 'Your account and the demo workspace. Blog settings are managed by administrators.'
            : isAdmin
              ? 'Blog details and your account.'
              : 'Your account. Blog settings are managed by administrators.'
        }
      />

      <div className={styles.grid}>
        <Panel title="Blog" titleId="blog-settings-title">
          {isAdmin ? (
            <BlogSettingsForm key={resetCount} initial={data.settings} />
          ) : (
            <dl className={styles.facts}>
              <dt>Blog name</dt>
              <dd>{data.settings.blogName}</dd>
              <dt>Introduction</dt>
              <dd>{data.settings.blogIntroduction || '—'}</dd>
              <dt>Default author</dt>
              <dd>{data.settings.defaultAuthor}</dd>
            </dl>
          )}
        </Panel>

        <div className={styles.column}>
          <Panel title="Your account" titleId="account-title">
            <dl className={styles.facts}>
              <dt>Name</dt>
              <dd>{person.name}</dd>
              <dt>Email</dt>
              <dd>{person.email}</dd>
              <dt>Role</dt>
              <dd>
                {ROLE_LABELS[person.role]}
                <span className={styles.muted}>{ROLE_DESCRIPTIONS[person.role]}</span>
              </dd>
            </dl>
            <p className={styles.note}>
              {IS_DEMO ? (
                'This is a simulated demo account. Passwords and sign-in security will be managed by the Stride server in Phase 2.'
              ) : (
                <>
                  To change your password, sign out and use <Link href="/login/reset">Forgot password?</Link> — a single-use
                  link is emailed to you. Your name, email and role are changed by an administrator.
                </>
              )}
            </p>
          </Panel>

          <Panel title="Backend connection" titleId="backend-title">
            <div className={styles.connection}>
              <PlugZap aria-hidden="true" />
              <div>
                {IS_DEMO ? (
                  <>
                    <p>
                      Status: <Badge tone="neutral">Not connected</Badge>
                    </p>
                    <p className={styles.muted}>
                      Phase 1 demo: sample data in this browser. The connected admin reads and saves content through the Stride
                      Laravel API.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Status: <Badge tone="success">Connected</Badge>
                    </p>
                    <p className={styles.muted}>Content is read from and saved to the Stride server ({APP.apiBaseUrl.replace(/^https?:\/\//, '')}).</p>
                  </>
                )}
              </div>
            </div>
          </Panel>

          {IS_DEMO && (
          <Panel title="Demo workspace" titleId="workspace-title">
            <dl className={styles.facts}>
              <dt>Saved in</dt>
              <dd>{persistence?.mode === 'browser' ? 'This browser (local storage)' : 'Memory only — lost on reload'}</dd>
              <dt>Storage used</dt>
              <dd>About {formatBytes(repository.storageUsage())}</dd>
            </dl>
            {isAdmin ? (
              <Button variant="dangerGhost" icon={<RotateCcw aria-hidden="true" />} onClick={() => setConfirmReset(true)}>
                Reset demo workspace…
              </Button>
            ) : (
              <p className={styles.note}>Only administrators can reset the demo workspace.</p>
            )}
          </Panel>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo workspace?"
        confirmLabel="Reset demo workspace"
        tone="danger"
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          await repository.resetWorkspace();
          setResetCount((n) => n + 1);
          notify('Demo workspace reset to the original sample content.');
        }}
      >
        <p>
          All local changes in this browser — articles, categories, uploads, team and settings — will be replaced with the
          original sample content. The live website is not affected.
        </p>
      </ConfirmDialog>
    </>
  );
}
