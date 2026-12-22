'use client';

import { useState } from 'react';
import { DataError, errorMessage } from '@/data/errors';
import { useRepository } from '@/data/WorkspaceProvider';
import { useCurrentUser } from '@/features/auth/SessionProvider';
import type { MediaItem } from './model';
import { IS_DEMO } from '@/config/app';
import { UploadError, prepareApiUpload, prepareUpload } from './upload';

export interface UploadResult {
  uploaded: MediaItem[];
  errors: string[];
  storageFull: boolean;
}

/** Validates, processes and saves files one by one; collects a readable error per rejected file. */
export function useMediaUpload() {
  const repository = useRepository();
  const { actor } = useCurrentUser();
  const [busy, setBusy] = useState(false);

  const upload = async (files: FileList | File[]): Promise<UploadResult> => {
    setBusy(true);
    const result: UploadResult = { uploaded: [], errors: [], storageFull: false };
    try {
      for (const file of Array.from(files)) {
        try {
          const prepared = IS_DEMO ? await prepareUpload(file) : await prepareApiUpload(file);
          result.uploaded.push(await repository.addMedia(prepared, actor));
        } catch (error) {
          if (error instanceof DataError && error.code === 'storage-full') {
            result.storageFull = true;
            result.errors.push(`“${file.name}” wasn’t saved: ${error.message}`);
          } else if (error instanceof UploadError || (error instanceof DataError && error.code === 'validation')) {
            result.errors.push(error.message);
          } else {
            result.errors.push(`“${file.name}” wasn’t uploaded: ${errorMessage(error)}`);
          }
        }
      }
    } finally {
      setBusy(false);
    }
    return result;
  };

  return { upload, busy };
}
