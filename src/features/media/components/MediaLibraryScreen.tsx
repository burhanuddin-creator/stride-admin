'use client';

import { ImageOff, Info, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository, useWorkspaceData } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import { LIMITS, mediaIdsUsedBy } from '@/features/blogs/model';
import { formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { MAX_UPLOAD_BYTES, formatBytes, type MediaItem } from '../model';
import { useMediaUpload } from '../useMediaUpload';
import styles from './Media.module.css';
import { UploadButton } from './UploadButton';
import { IS_DEMO } from '@/config/app';

function MediaDetailsDialog({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const { articles } = useWorkspaceData();
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const notify = useToast();
  const [name, setName] = useState(item.name);
  const [alt, setAlt] = useState(item.alt);
  const [credit, setCredit] = useState(item.credit);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const usedBy = articles.filter((a) => mediaIdsUsedBy(a).includes(item.id));

  const save = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await repository.updateMedia(item.id, { name, alt, credit }, actor);
      notify('Image details saved.');
      onClose();
    } catch (error) {
      if (error instanceof DataError && error.fieldErrors) setErrors(error.fieldErrors);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog
        open
        size="lg"
        onClose={onClose}
        dismissDisabled={busy}
        title="Image details"
        footer={
          <>
            <Button
              variant="dangerGhost"
              icon={<Trash2 aria-hidden="true" />}
              disabled={busy || usedBy.length > 0}
              aria-describedby={usedBy.length ? 'media-in-use' : undefined}
              onClick={() => setConfirmDelete(true)}
            >
              Delete image
            </Button>
            <span style={{ flex: 1 }} />
            <Button onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="media-form" busy={busy}>
              Save details
            </Button>
          </>
        }
      >
        <div className={styles.details}>
          <div className={styles.detailsImage}>
            <img src={item.src} alt={item.alt} width={item.width} height={item.height} />
            {item.illustrative && (
              <Alert tone="info">
                Generated illustration from the approved Stride website image package — not a photograph of Stride staff,
                patients or the clinic.
              </Alert>
            )}
            <dl className={styles.facts}>
              <dt>Dimensions</dt>
              <dd>
                {item.width} × {item.height} px
              </dd>
              <dt>File</dt>
              <dd>
                {item.mimeType.replace('image/', '').toUpperCase()} · {formatBytes(item.sizeBytes)}
              </dd>
              <dt>Added</dt>
              <dd>{item.source === 'sample' ? 'Sample image' : `Uploaded ${formatShortDate(item.uploadedAt)}`}</dd>
            </dl>
          </div>
          <form
            id="media-form"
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
            <Field id="media-name" label="Name" error={errors.name}>
              {(control) => <input {...control} data-autofocus className={formStyles.control} value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
            <Field
              id="media-alt"
              label="Image description (alt text)"
              hint="Used as the default description when this image is chosen for an article."
              error={errors.alt}
              count={{ value: alt.length, max: LIMITS.coverAlt }}
            >
              {(control) => <textarea {...control} className={formStyles.control} rows={3} value={alt} onChange={(e) => setAlt(e.target.value)} />}
            </Field>
            <Field id="media-credit" label="Credit" optional error={errors.credit} count={{ value: credit.length, max: LIMITS.credit }}>
              {(control) => <input {...control} className={formStyles.control} value={credit} onChange={(e) => setCredit(e.target.value)} />}
            </Field>
            <div id="media-in-use">
              <p className={formStyles.label}>Used in</p>
              {usedBy.length ? (
                <>
                  <ul className={styles.usage}>
                    {usedBy.map((a) => (
                      <li key={a.id}>
                        <Link href={`/blogs/articles/${a.id}`}>{a.title}</Link>
                      </li>
                    ))}
                  </ul>
                  <p className={formStyles.hint}>Images used by articles can’t be deleted. Replace them in those articles first.</p>
                </>
              ) : (
                <p className={formStyles.hint}>Not used by any article.</p>
              )}
            </div>
          </form>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${item.name}”?`}
        confirmLabel="Delete image"
        tone="danger"
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await repository.deleteMedia(item.id, actor);
          notify(`Deleted “${item.name}”.`);
          onClose();
        }}
      >
        <p>
          The image will be removed from the media library. This can’t be undone.
        </p>
      </ConfirmDialog>
    </>
  );
}

export function MediaLibraryScreen() {
  const { media, articles } = useWorkspaceData();
  const repository = useRepository();
  const { upload, busy } = useMediaUpload();
  const notify = useToast();
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [storageFull, setStorageFull] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return media.filter((m) => !q || `${m.name} ${m.alt} ${m.credit}`.toLowerCase().includes(q));
  }, [media, query]);

  const usage = (id: string) => articles.filter((a) => mediaIdsUsedBy(a).includes(id)).length;
  const openItem = media.find((m) => m.id === openId);
  const used = repository.storageUsage();

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: 'Media library' }]}
        title="Media library"
        description="Images for article covers and content. Add a clear description and credit to each image."
        actions={
          <UploadButton
            busy={busy}
            onFiles={async (files) => {
              const result = await upload(files);
              setUploadErrors(result.errors);
              setStorageFull(result.storageFull);
              if (result.uploaded.length) {
                notify(`Uploaded ${result.uploaded.length} image${result.uploaded.length === 1 ? '' : 's'}. Add a description next.`);
                setQuery('');
                if (result.uploaded.length === 1) setOpenId(result.uploaded[0].id);
              }
            }}
          />
        }
      />

      <div className={styles.stack} style={{ marginBottom: 'var(--space-5)' }}>
        {IS_DEMO ? (
          <Alert tone="info" title="Uploads in Phase 1">
            JPG, PNG or WebP, up to {formatBytes(MAX_UPLOAD_BYTES)} each. Demo uploads are resized and saved in this browser
            only (about {formatBytes(used)} used), so browser storage can fill up. Durable uploads to the Stride server will be
            connected in Phase 2. Sample images are generated illustrations from the approved Stride website package.
          </Alert>
        ) : (
          <Alert tone="info" title="Uploading images">
            JPG, PNG or WebP, up to {formatBytes(MAX_UPLOAD_BYTES)} each and at least 50 pixels wide and tall. Images are stored
            on the Stride server as uploaded, so export them at web size (about 2000 pixels wide) and without location data.
            Images used by an article can’t be deleted.
          </Alert>
        )}
        {storageFull && (
          <Alert tone="error" title="Browser storage is full" live>
            Some images weren’t saved. Delete unused uploads below, or reset the demo workspace in Settings, then try again.
          </Alert>
        )}
        {uploadErrors.length > 0 && (
          <Alert tone="error" title="Some files weren’t uploaded" live>
            <ul style={{ margin: 0, paddingLeft: '1.1em' }}>
              {uploadErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
      </div>

      <div className={styles.toolbar}>
        <div className={cn(formStyles.field, styles.search)}>
          <label htmlFor="media-search" className={formStyles.label}>
            Search images
          </label>
          <input
            id="media-search"
            type="search"
            className={formStyles.control}
            placeholder="Name, description or credit"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <p className={formStyles.hint} aria-live="polite">
          {visible.length === media.length ? `${media.length} images` : `${visible.length} of ${media.length} images match`}
        </p>
      </div>

      {visible.length ? (
        <ul className={styles.grid} aria-label="Images">
          {visible.map((item) => {
            const count = usage(item.id);
            return (
              <li key={item.id}>
                <button type="button" className={styles.card} onClick={() => setOpenId(item.id)} data-testid="media-card">
                  <span className={styles.imageBox}>
                    <img src={item.src} alt="" loading="lazy" />
                    {item.illustrative && (
                      <span className={styles.imageBadge}>
                        <Badge tone="neutral">Illustration</Badge>
                      </span>
                    )}
                  </span>
                  <span className={styles.cardBody}>
                    <span className={styles.cardTitle}>{item.name}</span>
                    <span className={styles.cardMeta}>
                      {item.width} × {item.height} · {formatBytes(item.sizeBytes)}
                    </span>
                    <span className={styles.cardMeta}>{count ? `Used in ${count} article${count === 1 ? '' : 's'}` : 'Not used'}</span>
                    {!item.alt && <span className={cn(styles.cardMeta, styles.missingAlt)}>Needs a description</span>}
                    <span className="visually-hidden">— open details</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={media.length ? <Info aria-hidden="true" /> : <ImageOff aria-hidden="true" />} title={media.length ? 'No images match your search' : 'No images yet'}>
          {media.length ? 'Try another word, or clear the search.' : 'Upload a JPG, PNG or WebP image to start the library.'}
        </EmptyState>
      )}

      {openItem && <MediaDetailsDialog key={openItem.id} item={openItem} onClose={() => setOpenId(null)} />}
    </>
  );
}
