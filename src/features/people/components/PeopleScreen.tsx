'use client';

import { Pencil, Send, Trash2, UserPlus } from 'lucide-react';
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
import { IS_DEMO } from '@/config/app';

/** Status choices when editing: the demo's own set, or what the server supports (invited stays invited until accepted). */
function statusOptions(current: PersonStatus): PersonStatus[] {
  if (IS_DEMO) return ['active', 'invitation-draft', 'inactive'];
  return current === 'invited' ? ['invited', 'inactive'] : ['active', 'inactive'];
}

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
      title={original ? (IS_DEMO ? 'Edit sample account' : 'Edit account') : IS_DEMO ? 'Prepare an invitation draft' : 'Invite a team member'}
      description={
        original
          ? undefined
          : IS_DEMO
            ? 'Records the invitation in this demo. No email is sent.'
            : 'They receive an email with a single-use link (valid for 72 hours) to choose their own password.'
      }
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="person-form" busy={busy}>
            {original ? 'Save account' : IS_DEMO ? 'Save invitation draft' : 'Send invitation'}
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
        <Field
          id="person-email"
          label="Email address"
          hint={IS_DEMO ? 'Use example addresses in the demo — invitations aren’t sent.' : 'They sign in with this address.'}
          error={errors.email}
        >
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
          <Field
            id="person-status"
            label="Status"
            hint={isSelf ? undefined : IS_DEMO ? 'Inactive accounts can’t use the demo entry buttons.' : 'Inactive accounts can’t sign in, and are signed out at once.'}
          >
            {(control) => (
              <select
                {...control}
                className={formStyles.control}
                value={status}
                disabled={isSelf}
                onChange={(e) => setStatus(e.target.value as PersonStatus)}
              >
                {statusOptions(original.status).map((s) => (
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

  const statusTone = (s: PersonStatus) => (s === 'active' ? 'success' : s === 'invitation-draft' || s === 'invited' ? 'warning' : 'neutral');
  const [resending, setResending] = useState<string | null>(null);
  const resend = async (p: Person) => {
    if (!repository.resendInvitation || resending) return;
    setResending(p.id);
    try {
      const sent = await repository.resendInvitation(p.id, actor);
      notify(sent ? `Sent a new invitation to ${p.email}.` : `New invitation link created for ${p.name}, but email is turned off on the server — ask the server administrator for the link.`);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setResending(null);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'People & access' }]}
        title="People & access"
        description={
          IS_DEMO
            ? 'Sample team accounts for the demonstration. Administrators manage the team and workspace settings; client editors manage articles, categories and media.'
            : 'Who can sign in to Stride Admin. Administrators manage the team and settings; client editors manage articles, categories and media.'
        }
        actions={
          <Button variant="primary" icon={<UserPlus aria-hidden="true" />} onClick={() => setEditing({ mode: 'invite' })}>
            {IS_DEMO ? 'Prepare invitation' : 'Invite someone'}
          </Button>
        }
      />

      <div style={{ display: 'grid', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
        {IS_DEMO && (
          <Alert tone="warning" title="Roles here are not security">
            These roles only change what this demo shows. Anyone with browser access could change them. In Phase 2 the Stride
            server (Laravel) will authenticate every person and enforce permissions on every request.
          </Alert>
        )}
        {invited && IS_DEMO && (
          <Alert tone="success" title="Invitation draft saved" live>
            {invited.name} ({invited.email}) was added as an invitation draft. No email was sent — invitations will be sent
            by the Stride server in Phase 2.
          </Alert>
        )}
        {invited && !IS_DEMO && (
          <Alert tone={repository.lastInvitationEmailSent?.() ? 'success' : 'warning'} title="Invitation created" live>
            {repository.lastInvitationEmailSent?.()
              ? `${invited.name} (${invited.email}) will receive an email with a link to choose a password. The link works once and expires in 72 hours.`
              : `${invited.name} (${invited.email}) was added, but email is turned off on the server, so no message was sent. The server administrator can create the link with “php artisan stride:admin:invite-link”.`}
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
                        {!IS_DEMO && p.status === 'invited' && (
                          <Button size="sm" icon={<Send aria-hidden="true" />} busy={resending === p.id} onClick={() => void resend(p)}>
                            Resend<span className="visually-hidden"> invitation to {p.name}</span>
                          </Button>
                        )}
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
          {removing?.name} ({removing?.email}) will be removed{IS_DEMO ? ' from this sample team' : ' and can no longer sign in'}. Their
          articles are kept.{IS_DEMO ? ' This changes the demo only.' : ''}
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
