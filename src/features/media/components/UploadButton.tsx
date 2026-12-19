'use client';

import { Upload } from 'lucide-react';
import { useId, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { ACCEPTED_EXTENSIONS } from '../model';
import styles from './Media.module.css';

/** A real file input (keyboard and screen-reader friendly) triggered by a styled button. */
export function UploadButton({
  onFiles,
  busy,
  multiple = true,
  label = 'Upload images',
}: {
  onFiles: (files: FileList) => void;
  busy?: boolean;
  multiple?: boolean;
  label?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={inputRef}
        id={id}
        type="file"
        className={styles.fileInput}
        accept={ACCEPTED_EXTENSIONS}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        data-testid="media-file-input"
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <Button variant="primary" icon={<Upload aria-hidden="true" />} busy={busy} onClick={() => inputRef.current?.click()}>
        {busy ? 'Uploading…' : label}
      </Button>
    </>
  );
}
