'use client';

import { FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyState } from '@/components/ui/States';
import tableStyles from '@/components/ui/Table.module.css';
import { useToast } from '@/components/ui/Toast';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository, useWorkspaceData } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { LIMITS, UNCATEGORIZED_LABEL, type Category } from '../model';

type Editing = { mode: 'create' } | { mode: 'edit'; category: Category } | null;

function CategoryDialog({ editing, articleCount, onClose }: { editing: Exclude<Editing, null>; articleCount: number; onClose: () => void }) {
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const original = editing.mode === 'edit' ? editing.category : null;
  const [name, setName] = useState(original?.name ?? '');
  const [description, setDescription] = useState(original?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const renaming = !!original && name.trim() !== original.name && name.trim() !== '';

  const submit = async () => {
    setBusy(true);
    setFormError(null);
    try {
      if (original) {
        const saved = await repository.updateCategory(original.id, { name, description }, actor);
        notify(renaming ? `Renamed to “${saved.name}”. ${articleCount} article${articleCount === 1 ? '' : 's'} updated.` : 'Category saved.');
      } else {
        const saved = await repository.createCategory({ name, description }, actor);
        notify(`Added “${saved.name}”.`);
      }
      onClose();
    } catch (error) {
      if (error instanceof DataError && error.fieldErrors) {
        setErrors(error.fieldErrors);
        document.getElementById(error.fieldErrors.name ? 'category-name' : 'category-description')?.focus();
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
      title={original ? 'Edit category' : 'Add category'}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} type="submit" form="category-form">
            {original ? 'Save category' : 'Add category'}
          </Button>
        </>
      }
    >
      <form
        id="category-form"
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
        <Field id="category-name" label="Name" error={errors.name} count={{ value: name.length, max: LIMITS.categoryName }}>
          {(control) => (
            <input
              {...control}
              data-autofocus
              className={formStyles.control}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((x) => ({ ...x, name: '' }));
              }}
            />
          )}
        </Field>
        <Field
          id="category-description"
          label="Description"
          optional
          error={errors.description}
          count={{ value: description.length, max: LIMITS.categoryDescription }}
        >
          {(control) => (
            <textarea {...control} className={formStyles.control} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          )}
        </Field>
        {renaming && articleCount > 0 && (
          <Alert tone="info">
            {articleCount} article{articleCount === 1 ? '' : 's'} in this category will show the new name.
          </Alert>
        )}
      </form>
    </Dialog>
  );
}

export function CategoriesScreen() {
  const { categories, articles } = useWorkspaceData();
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const countFor = (id: string | null) =>
    articles.filter((a) => (id === null ? !a.categoryId || !categories.some((c) => c.id === a.categoryId) : a.categoryId === id)).length;
  const publishedFor = (id: string) => articles.filter((a) => a.categoryId === id && a.status === 'published').length;
  const uncategorized = countFor(null);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Blogs' }, { label: 'Categories' }]}
        title="Categories"
        description="Group articles by topic. Renaming a category updates every article in it; deleting one keeps its articles and marks them Uncategorized."
        actions={
          <Button variant="primary" icon={<FolderPlus aria-hidden="true" />} onClick={() => setEditing({ mode: 'create' })}>
            Add category
          </Button>
        }
      />

      <Panel flush>
        {categories.length === 0 && uncategorized === 0 ? (
          <EmptyState
            title="No categories yet"
            actions={
              <Button variant="primary" onClick={() => setEditing({ mode: 'create' })}>
                Add the first category
              </Button>
            }
          >
            Categories help readers find related articles.
          </EmptyState>
        ) : (
          <div className={tableStyles.scroll} role="region" aria-label="Categories table" tabIndex={0}>
            <table className={tableStyles.table} style={{ minWidth: 640 }}>
              <caption className="visually-hidden">Categories with article counts</caption>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Description</th>
                  <th scope="col">Articles</th>
                  <th scope="col">Published</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} data-testid="category-row">
                    <th scope="row" className={tableStyles.rowHeader}>
                      {c.name}
                      <div className={tableStyles.subtle}>
                        /{c.slug}
                      </div>
                    </th>
                    <td className={tableStyles.muted}>{c.description || '—'}</td>
                    <td className={tableStyles.num} data-testid="category-count">
                      {countFor(c.id)}
                    </td>
                    <td className={tableStyles.num}>{publishedFor(c.id)}</td>
                    <td>
                      <div className={tableStyles.actions}>
                        <Button size="sm" icon={<Pencil aria-hidden="true" />} onClick={() => setEditing({ mode: 'edit', category: c })}>
                          Edit<span className="visually-hidden"> {c.name}</span>
                        </Button>
                        <Button size="sm" variant="dangerGhost" icon={<Trash2 aria-hidden="true" />} onClick={() => setDeleting(c)}>
                          Delete<span className="visually-hidden"> {c.name}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className={tableStyles.rowHeader} style={{ fontStyle: 'italic' }}>
                    {UNCATEGORIZED_LABEL}
                  </th>
                  <td className={tableStyles.muted}>Articles without a category. Not editable.</td>
                  <td className={tableStyles.num} data-testid="uncategorized-count">
                    {uncategorized}
                  </td>
                  <td className={tableStyles.num}>
                    {articles.filter((a) => a.status === 'published' && (!a.categoryId || !categories.some((c) => c.id === a.categoryId))).length}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {editing && (
        <CategoryDialog
          editing={editing}
          articleCount={editing.mode === 'edit' ? countFor(editing.category.id) : 0}
          onClose={() => setEditing(null)}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title={`Delete “${deleting?.name ?? ''}”?`}
        confirmLabel="Delete category"
        tone="danger"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const moved = await repository.deleteCategory(deleting.id, actor);
          notify(`Deleted “${deleting.name}”.${moved ? ` ${moved} article${moved === 1 ? ' is' : 's are'} now Uncategorized.` : ''}`);
        }}
      >
        <p>
          {deleting && countFor(deleting.id) > 0
            ? `Its ${countFor(deleting.id)} article${countFor(deleting.id) === 1 ? '' : 's'} will be kept and marked ${UNCATEGORIZED_LABEL}. Published articles without a category will need one before their next update.`
            : 'No articles use this category.'}
        </p>
      </ConfirmDialog>
    </>
  );
}
