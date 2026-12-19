'use client';

import { Pencil, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import tableStyles from '@/components/ui/Table.module.css';
import { useToast } from '@/components/ui/Toast';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository, useWorkspaceData } from '@/data/WorkspaceProvider';
import { RequireCapability } from '@/features/auth/RequireCapability';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, STATUS_LABELS, type Person, type PersonStatus, type Role } from '../model';

type Editing = { mode: 'invite' } | { mode: 'edit'; person: Person } | null;

function PersonDialog({ editing, onClose, onInvited }: { editing: Exclude<Editing, null>; onClose: () => void; onInvited: (p: Person) => void }) {
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const original = editing.mode === 'edit' ? editing.person : null;
  const isSelf = original?.id === actor.id;
  const [name, setName] = useState(original?.name ?? '');
  const [email, setEmail] = useState(original?.email ?? '');
  const [role, setRole] = useState<Role>(original?.role ?? 'editor');
  const [status, setStatus] = useState<PersonStatus>(original?.status ?? 'invitation-draft');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setFormError(null);
    setErrors({});
    try {
      if (original) {
        await repository.updatePerson(original.id, { name, email, role, status }, actor);
        notify(`Saved ${name.trim()}.`);
      } else {
        onInvited(await repository.createInvitationDraft({ name, email, role }, actor));
      }
      onClose();
    } catch (error) {
      if (error instanceof DataError && error.fieldErrors && error.code === 'validation') {
        setErrors(error.fieldErrors);
        document.getElementById(error.fieldErrors.name ? 'person-name' : 'person-email')?.focus();
      } else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissDisabled={busy}
      title={original ? 'Edit sample account' : 'Prepare an invitation draft'}
      description={original ? undefined : 'Records the invitation in this demo. No email is sent.'}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="person-form" busy={busy}>
            {original ? 'Save account' : 'Save invitation draft'}
          </Button>
        </>
      }
    >
      <form
        id="person-form"
        noValidate
        style={{ display: 'grid', gap: 'var(--space-4)' }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && (
          <Alert tone="error" live>
            {formError}
          </Alert>
        )}
        <Field id="person-name" label="Name" error={errors.name}>
          {(control) => <input {...control} data-autofocus className={formStyles.control} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field id="person-email" label="Email address" hint="Use example addresses in the demo — invitations aren’t sent." error={errors.email}>
          {(control) => (
            <input {...control} className={formStyles.control} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          )}
        </Field>
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'grid', gap: 'var(--space-2)' }} aria-describedby={isSelf ? 'self-role-note' : undefined}>
          <legend className={formStyles.label} style={{ marginBottom: 'var(--space-2)' }}>
            Role
          </legend>
          {(['administrator', 'editor'] as Role[]).map((r) => (
            <label key={r} style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start', cursor: isSelf ? 'not-allowed' : 'pointer' }}>
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                disabled={isSelf}
                onChange={() => setRole(r)}
                style={{ width: 18, height: 18, marginTop: 3, accentColor: 'var(--color-action-primary)' }}
              />
              <span>
                <strong>{ROLE_LABELS[r]}</strong>
                <span className={formStyles.hint} style={{ display: 'block' }}>
                  {ROLE_DESCRIPTIONS[r]}
                </span>
              </span>
            </label>
          ))}
          {errors.role && <p className={formStyles.error}>{errors.role}</p>}
        </fieldset>
        {original && (
          <Field id="person-status" label="Status" hint={isSelf ? undefined : 'Inactive accounts can’t use the demo entry buttons.'}>
            {(control) => (
              <select
                {...control}
                className={formStyles.control}
                value={status}
                disabled={isSelf}
                onChange={(e) => setStatus(e.target.value as PersonStatus)}
              >
                {(Object.keys(STATUS_LABELS) as PersonStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {isSelf && (
          <p id="self-role-note" className={formStyles.hint}>
            This is the account you’re signed in with. To prevent locking yourself out, its role and status can’t be changed
            here — ask another administrator.
          </p>
        )}
      </form>
    </Dialog>
  );
}

function PeopleContent() {
  const { people } = useWorkspaceData();
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [invited, setInvited] = useState<Person | null>(null);

  const statusTone = (s: PersonStatus) => (s === 'active' ? 'success' : s === 'invitation-draft' ? 'warning' : 'neutral');

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'People & access' }]}
        title="People & access"
        description="Sample team accounts for the demonstration. Administrators manage the team and workspace settings; client editors manage articles, categories and media."
        actions={
          <Button variant="primary" icon={<UserPlus aria-hidden="true" />} onClick={() => setEditing({ mode: 'invite' })}>
            Prepare invitation
          </Button>
        }
      />

      <div style={{ display: 'grid', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
        <Alert tone="warning" title="Roles here are not security">
          These roles only change what this demo shows. Anyone with browser access could change them. In Phase 2 the Stride
          server (Laravel) will authenticate every person and enforce permissions on every request.
        </Alert>
        {invited && (
          <Alert tone="success" title="Invitation draft saved" live>
            {invited.name} ({invited.email}) was added as an invitation draft. No email was sent — invitations will be sent
            by the Stride server in Phase 2.
          </Alert>
        )}
      </div>

      <Panel flush title="Team" titleId="team-title">
        <div className={tableStyles.scroll} role="region" aria-label="Team table" tabIndex={0}>
          <table className={tableStyles.table} style={{ minWidth: 720 }}>
            <caption className="visually-hidden">Team members</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const self = p.id === actor.id;
                return (
                  <tr key={p.id} data-testid="person-row">
                    <th scope="row" className={tableStyles.rowHeader}>
                      {p.name} {self && <Badge tone="teal">You</Badge>}
                    </th>
                    <td>{p.email}</td>
                    <td>{ROLE_LABELS[p.role]}</td>
                    <td>
                      <Badge tone={statusTone(p.status)}>{STATUS_LABELS[p.status]}</Badge>
                    </td>
                    <td>
                      <div className={tableStyles.actions}>
                        <Button size="sm" icon={<Pencil aria-hidden="true" />} onClick={() => setEditing({ mode: 'edit', person: p })}>
                          Edit<span className="visually-hidden"> {p.name}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="dangerGhost"
                          icon={<Trash2 aria-hidden="true" />}
                          disabled={self}
                          title={self ? 'You can’t remove the account you’re signed in with' : undefined}
                          onClick={() => setRemoving(p)}
                        >
                          Remove<span className="visually-hidden"> {p.name}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {editing && (
        <PersonDialog
          key={editing.mode === 'edit' ? editing.person.id : 'invite'}
          editing={editing}
          onClose={() => setEditing(null)}
          onInvited={(p) => setInvited(p)}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        title={`Remove ${removing?.name ?? ''}?`}
        confirmLabel="Remove account"
        tone="danger"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          await repository.removePerson(removing.id, actor);
          notify(`Removed ${removing.name}.`);
        }}
      >
        <p>
          {removing?.name} ({removing?.email}) will be removed from this sample team. Their articles are kept. This changes the
          demo only.
        </p>
      </ConfirmDialog>
    </>
  );
}

export function PeopleScreen() {
  return (
    <RequireCapability capability="team.manage" fallbackTitle="People & access">
      <PeopleContent />
    </RequireCapability>
  );
}
