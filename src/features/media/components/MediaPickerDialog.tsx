'use client';

import { Check } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, formStyles } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/States';
import { useWorkspaceData } from '@/data/WorkspaceProvider';
import { LIMITS } from '@/features/blogs/model';
import { cn } from '@/lib/cn';
import type { MediaItem } from '../model';
import { useMediaUpload } from '../useMediaUpload';
import styles from './Media.module.css';
import { UploadButton } from './UploadButton';
import { IS_DEMO } from '@/config/app';

interface MediaPickerDialogProps {
  open: boolean;
  mode: 'cover' | 'body';
  selectedId?: string | null;
  onClose: () => void;
  /** `alt` is the description to use for this placement (body images require one). */
  onSelect: (media: MediaItem, alt: string) => void;
}

export function MediaPickerDialog(props: MediaPickerDialogProps) {
  // Remount the contents each time it opens so the selection starts fresh.
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      size="xl"
      title={props.mode === 'cover' ? 'Choose a cover image' : 'Insert an image'}
      description="Choose from the media library or upload a new JPG, PNG or WebP image."
    >
      {props.open && <PickerBody {...props} />}
    </Dialog>
  );
}

function PickerBody({ mode, selectedId, onClose, onSelect }: MediaPickerDialogProps) {
  const { media } = useWorkspaceData();
  const { upload, busy } = useMediaUpload();
  const [query, setQuery] = useState('');
  const [chosenId, setChosenId] = useState<string | null>(selectedId ?? null);
  const [alt, setAlt] = useState(() => media.find((m) => m.id === selectedId)?.alt ?? '');
  const [altError, setAltError] = useState<string>();
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);

  const chosen = media.find((m) => m.id === chosenId);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return media.filter((m) => !q || `${m.name} ${m.alt} ${m.credit}`.toLowerCase().includes(q));
  }, [media, query]);

  const choose = (item: MediaItem) => {
    setChosenId(item.id);
    setAlt(item.alt);
    setAltError(undefined);
  };

  const confirm = () => {
    if (!chosen) return;
    const description = alt.trim();
    if (mode === 'body' && description.length < 10) {
      setAltError('Describe what the image shows (at least a short sentence) so screen-reader users get the same information.');
      document.getElementById('picker-alt')?.focus();
      return;
    }
    if (description.length > LIMITS.coverAlt) {
      setAltError(`Keep the description under ${LIMITS.coverAlt} characters.`);
      return;
    }
    onSelect(chosen, description);
  };

  return (
    <div className={styles.stack}>
      <div className={styles.toolbar}>
        <div className={cn(formStyles.field, styles.search)}>
          <label htmlFor="picker-search" className={formStyles.label}>
            Search images
          </label>
          <input
            id="picker-search"
            type="search"
            className={formStyles.control}
            placeholder="Name, description or credit"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <UploadButton
          busy={busy}
          label="Upload new image"
          onFiles={async (files) => {
            const result = await upload(files);
            setUploadErrors(result.errors);
            const last = result.uploaded[result.uploaded.length - 1];
            if (last) {
              setQuery('');
              choose(last);
            }
          }}
        />
      </div>
      <p className={styles.uploadNote}>
        {IS_DEMO
          ? 'Demo uploads are resized and kept in this browser only (up to 5 MB each). Durable uploads to the Stride server will be connected in Phase 2.'
          : 'JPG, PNG or WebP, up to 5 MB each. Uploads are saved to the Stride media library.'}
      </p>
      {uploadErrors.length > 0 && (
        <Alert tone="error" title="Some files weren’t uploaded" live>
          <ul style={{ margin: 0, paddingLeft: '1.1em' }}>
            {uploadErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className={styles.pickerLayout}>
        {visible.length ? (
          <ul className={cn(styles.grid, styles.pickerGrid)} aria-label="Media library images">
            {visible.map((item) => (
              <li key={item.id}>
                <button type="button" className={styles.card} aria-pressed={item.id === chosenId} onClick={() => choose(item)}>
                  <span className={styles.imageBox}>
                    <img src={item.src} alt="" loading="lazy" />
                    {item.id === chosenId && (
                      <span className={styles.selectedMark} aria-hidden="true">
                        <Check />
                      </span>
                    )}
                  </span>
                  <span className={styles.cardBody}>
                    <span className={styles.cardTitle}>{item.name}</span>
                    <span className={styles.cardMeta}>{item.illustrative ? 'Illustration (sample)' : 'Uploaded'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={media.length ? 'No images match your search' : 'The media library is empty'}>
            {media.length ? 'Try another word.' : 'Upload a JPG, PNG or WebP image to get started.'}
          </EmptyState>
        )}

        <aside className={styles.pickerSide} aria-label="Selected image">
          {chosen ? (
            <>
              <img src={chosen.src} alt="" />
              <strong>{chosen.name}</strong>
              {chosen.illustrative && <Badge tone="outline">Generated illustration</Badge>}
              {mode === 'body' ? (
                <Field
                  id="picker-alt"
                  label="Image description (alt text)"
                  hint="Prefilled from the media library. Adjust it for this article if needed."
                  error={altError}
                  count={{ value: alt.length, max: LIMITS.coverAlt }}
                >
                  {(control) => (
                    <textarea {...control} className={formStyles.control} rows={3} value={alt} onChange={(e) => setAlt(e.target.value)} />
                  )}
                </Field>
              ) : (
                <p className={styles.uploadNote}>
                  {chosen.alt ? `Library description: “${chosen.alt}”` : 'This image has no description yet — add one in the cover section.'}
                </p>
              )}
              <Button variant="primary" onClick={confirm}>
                {mode === 'cover' ? 'Use as cover image' : 'Insert image'}
              </Button>
            </>
          ) : (
            <p className={styles.uploadNote}>Select an image to see it here.</p>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </aside>
      </div>
    </div>
  );
}
