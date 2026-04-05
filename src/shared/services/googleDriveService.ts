import { captureError } from '../utils/errorLogger';
import { validateAppsScriptPayloadSize } from '../utils/fileValidator';

export interface DriveSyncError extends Error {
  code: string;
  retryable: boolean;
  status?: number;
}

interface SyncRetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, maxAttempts: number, error: DriveSyncError) => void;
}

const isPlaceholderScriptUrl = (url: string) => {
  return !url || url === '' || url === 'https://script.google.com/macros/s/...';
};

const createDriveError = (
  message: string,
  code: string,
  retryable: boolean,
  status?: number,
): DriveSyncError => {
  const err = new Error(message) as DriveSyncError;
  err.code = code;
  err.retryable = retryable;
  err.status = status;
  return err;
};

const toBase64 = async (file: File | Blob): Promise<string> => {
  const reader = new FileReader();
  return await new Promise<string>((resolve, reject) => {
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      if (!base64) {
        reject(
          createDriveError(
            'Failed to encode file payload for Drive sync.',
            'FILE_ENCODING_FAILED',
            false,
          ),
        );
        return;
      }
      resolve(base64);
    };
    reader.onerror = () =>
      reject(createDriveError('Failed to read file for Drive sync.', 'FILE_READ_FAILED', false));
    reader.readAsDataURL(file);
  });
};

const getMimeType = (fileName: string) => {
  if (fileName.endsWith('.xlsx'))
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (fileName.endsWith('.json')) return 'application/json';
  return 'application/pdf';
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getRetryDelay = (attempt: number, baseDelayMs: number) => {
  const jitter = Math.floor(Math.random() * 250);
  return baseDelayMs * Math.pow(2, attempt - 1) + jitter;
};

/**
 * Sync file via Billing-Free Google Apps Script Web App
 * This allows silent background sync without requiring the Faculty to log in or
 * requiring a Firebase Blaze (paid) plan.
 */
export const syncFile = async (
  file: File | Blob,
  fileName: string,
  path: string[],
  scriptUrl: string,
  existingFileId?: string,
): Promise<string> => {
  if (isPlaceholderScriptUrl(scriptUrl)) {
    throw createDriveError(
      'Google Apps Script URL is missing. Configure it in Admin Settings before syncing.',
      'MISSING_SCRIPT_URL',
      false,
    );
  }

  try {
    const sizeValidation = validateAppsScriptPayloadSize(file.size);
    if (!sizeValidation.ok) {
      throw createDriveError(
        `${sizeValidation.error} Use a smaller file or migrate uploads to Firebase Storage for true 15MB support.`,
        'FILE_TOO_LARGE_FOR_TRANSPORT',
        false,
      );
    }

    if (import.meta.env.DEV)
      console.log(`Syncing ${fileName} to Google Drive (via Apps Script)...`);
    const base64Data = await toBase64(file);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

    let response: Response;
    try {
      response = await fetch(scriptUrl, {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          action: 'save',
          fileData: base64Data,
          fileName,
          folderPath: path,
          mimeType: getMimeType(fileName),
          existingFileId: existingFileId,
        }),
      });
    } catch (fetchErr: any) {
      if (fetchErr.name === 'AbortError') {
        throw createDriveError(
          'Drive sync timed out (30s). The file might still be processing on Google Drive.',
          'TIMEOUT_ERROR',
          true,
        );
      }
      throw fetchErr;
    } finally {
      clearTimeout(timeoutId);
    }

    const contentType = response.headers.get('content-type');
    let data: any = null;

    if (contentType && contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch (parseErr) {
        console.error('Failed to parse JSON response even though header said JSON:', parseErr);
      }
    }

    if (!response.ok) {
      const retryable =
        response.status >= 500 || response.status === 429 || response.status === 408;
      throw createDriveError(
        data?.message || `Drive sync failed with HTTP ${response.status}`,
        'HTTP_ERROR',
        retryable,
        response.status,
      );
    }

    if (data?.status === 'success' && data?.fileId) {
      if (import.meta.env.DEV) {
        console.group('%c🚀 Google Drive Sync Successful', 'color: #10b981; font-weight: bold;');
        console.log(`File: ${fileName}`);
        console.log(`ID: ${data.fileId}`);
        console.log(`Folder: ${data.folderId}`);
        console.log(`Path: ${path.join(' > ')}`);
        if (data.debug_path) console.log('Backend Traversal:', data.debug_path);
        console.groupEnd();
      }
      return data.fileId;
    }

    const errorMessage =
      data?.message || 'Unknown error during Drive sync. Backend returned success: false.';
    throw createDriveError(errorMessage, 'SCRIPT_ERROR', false);
  } catch (err: any) {
    captureError(err, { source: 'drive.syncFile', fileName, path: path.join(' > ') });
    if ((err as DriveSyncError)?.code) {
      throw err;
    }

    if (err.name === 'AbortError') {
      throw createDriveError('Drive sync request was aborted (timeout).', 'ABORT_ERROR', true);
    }

    throw createDriveError(
      err?.message || 'Unexpected Drive sync failure.',
      'UNKNOWN_SYNC_ERROR',
      false,
    );
  }
};

export const syncFileWithRetry = async (
  file: File | Blob,
  fileName: string,
  path: string[],
  scriptUrl: string,
  existingFileId?: string,
  options: SyncRetryOptions = {},
): Promise<string> => {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;

  let lastError: DriveSyncError | null = null;

  let triedWithoutExistingId = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await syncFile(file, fileName, path, scriptUrl, existingFileId);
    } catch (err: any) {
      const driveErr = (err as DriveSyncError)?.code
        ? (err as DriveSyncError)
        : createDriveError(err?.message || 'Drive sync failed.', 'UNKNOWN_SYNC_ERROR', false);

      lastError = driveErr;

      // If file not found (deleted), retry once without existingFileId
      const notFound =
        driveErr.code === 'SCRIPT_ERROR' &&
        /not found|file not found|no such file|cannot find/i.test(driveErr.message || '');
      if (existingFileId && notFound && !triedWithoutExistingId) {
        triedWithoutExistingId = true;
        existingFileId = undefined;
        continue; // Retry immediately without incrementing attempt
      }

      if (!driveErr.retryable || attempt === maxAttempts) {
        throw driveErr;
      }

      options.onRetry?.(attempt + 1, maxAttempts, driveErr);
      await sleep(getRetryDelay(attempt, baseDelayMs));
    }
  }

  throw lastError || createDriveError('Drive sync failed after retries.', 'RETRY_EXHAUSTED', false);
};

export const syncJsonFileWithVerification = async (
  content: unknown,
  fileName: string,
  path: string[],
  scriptUrl: string,
  existingFileId?: string,
  options: SyncRetryOptions = {},
): Promise<string> => {
  const blob = new Blob([JSON.stringify(content, null, 2)], {
    type: 'application/json',
  });

  const fileId = await syncFileWithRetry(blob, fileName, path, scriptUrl, existingFileId, options);
  const verifiedContent = await getFileContent(fileId, scriptUrl);

  if (typeof verifiedContent === 'undefined' || verifiedContent === null) {
    throw createDriveError(
      'JSON Drive verification failed after upload.',
      'JSON_VERIFY_FAILED',
      false,
    );
  }

  return fileId;
};

/**
 * Retrieves file content from Google Drive via Apps Script
 */
export const getFileContent = async (fileId: string, scriptUrl: string): Promise<any> => {
  if (!scriptUrl || !fileId) return null;

  try {
    // We append query params for GET request
    const url = `${scriptUrl}?action=read&fileId=${fileId}`;

    const response = await fetch(url);
    if (!response.ok) {
      const retryable =
        response.status >= 500 || response.status === 429 || response.status === 408;
      throw createDriveError(
        `Drive read failed with HTTP ${response.status}`,
        'READ_HTTP_ERROR',
        retryable,
        response.status,
      );
    }
    const data = await response.json();

    if (data.status === 'success') {
      // decipher based on type if needed, but for JSON we usually send the content directly
      // For this specific 'Pull' logic, we expect the script to return the content directly in the 'content' field
      return data.content;
    } else {
      // If file is deleted or not found
      console.error('File retrieval failed:', data.message);
      throw createDriveError(data.message || 'File not found on Drive', 'READ_FAILED', false);
    }
  } catch (err) {
    console.error('Error fetching file from Drive:', err);
    captureError(err, { source: 'drive.getFileContent', fileId });
    throw err;
  }
};

/**
 * Downloads a binary file (e.g. PDF) from Google Drive via Apps Script
 */
export const downloadFileAsBlob = async (fileId: string, scriptUrl: string): Promise<Blob> => {
  if (!scriptUrl || !fileId) {
    throw createDriveError(
      'Missing script URL or file ID for download',
      'DOWNLOAD_MISSING_PARAMS',
      false,
    );
  }

  try {
    const url = `${scriptUrl}?action=download&fileId=${fileId}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw createDriveError(
        `Drive download failed with HTTP ${response.status}`,
        'DOWNLOAD_HTTP_ERROR',
        response.status >= 500,
        response.status,
      );
    }

    const data = await response.json();

    if (data.status === 'success' && data.content) {
      // Decode base64 to binary
      const byteCharacters = atob(data.content);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      return new Blob([byteArray], { type: data.mimeType || 'application/pdf' });
    } else {
      throw createDriveError(data.message || 'File download failed', 'DOWNLOAD_FAILED', false);
    }
  } catch (err: any) {
    console.error('Error downloading file from Drive:', err);
    captureError(err, { source: 'drive.downloadFileAsBlob', fileId });
    throw (err as DriveSyncError)?.code
      ? err
      : createDriveError(err?.message || 'Download failed', 'DOWNLOAD_UNKNOWN_ERROR', false);
  }
};

/**
 * Deletes a folder on Google Drive via Apps Script
 */
export const deleteAssessmentFolder = async (path: string[], scriptUrl: string): Promise<void> => {
  if (isPlaceholderScriptUrl(scriptUrl)) {
    throw createDriveError(
      'Google Apps Script URL is missing. Configure it in Admin Settings before deleting folders.',
      'MISSING_SCRIPT_URL',
      false,
    );
  }

  try {
    if (import.meta.env.DEV) console.log(`Deleting Drive folder at path: ${path.join(' > ')}`);
    const response = await fetch(scriptUrl, {
      method: 'POST',
      body: JSON.stringify({
        action: 'deleteFolder',
        folderPath: path,
      }),
    });

    if (!response.ok) {
      const retryable =
        response.status >= 500 || response.status === 429 || response.status === 408;
      throw createDriveError(
        `Drive folder delete failed with HTTP ${response.status}`,
        'DELETE_HTTP_ERROR',
        retryable,
        response.status,
      );
    }

    const data = await response.json();
    if (data.status === 'success') {
      console.log('Drive folder deleted successfully.');
    } else if (
      String(data?.message || '')
        .toLowerCase()
        .includes('not found')
    ) {
      // Folder already deleted: treat as a successful idempotent outcome.
      console.info('Drive folder already absent; continuing.');
    } else {
      throw createDriveError(
        data?.message || 'Drive folder deletion failed.',
        'DELETE_FAILED',
        false,
      );
    }
  } catch (err: any) {
    console.error('GDrive Apps Script Delete Error:', err);
    captureError(err, { source: 'drive.deleteAssessmentFolder', path: path.join(' > ') });
    if ((err as DriveSyncError)?.code) throw err;
    throw createDriveError(
      err?.message || 'Unexpected Drive folder deletion failure.',
      'DELETE_UNKNOWN_ERROR',
      false,
    );
  }
};

/**
 * Deletes a file on Google Drive via Apps Script
 */
export const deleteFile = async (fileId: string, scriptUrl: string): Promise<void> => {
  if (isPlaceholderScriptUrl(scriptUrl) || !fileId) return;

  try {
    if (import.meta.env.DEV) console.log(`Deleting Drive file ID: ${fileId}`);
    const response = await fetch(scriptUrl, {
      method: 'POST',
      body: JSON.stringify({
        action: 'deleteFile',
        fileId: fileId,
      }),
    });

    if (!response.ok) {
      const retryable =
        response.status >= 500 || response.status === 429 || response.status === 408;
      throw createDriveError(
        `Drive file delete failed with HTTP ${response.status}`,
        'DELETE_HTTP_ERROR',
        retryable,
        response.status,
      );
    }

    const data = await response.json();
    if (data.status === 'success') {
      console.log('Drive file deleted successfully.');
    } else {
      console.warn('Drive file deletion message:', data?.message);
    }
  } catch (err: any) {
    console.error('GDrive Apps Script File Delete Error:', err);
    captureError(err, { source: 'drive.deleteFile', fileId });
  }
};

export interface CanonicalMigrationSummary {
  migrated: number;
  skipped: number;
  errors: number;
  dryRun: boolean;
  message?: string;
  log?: string[];
}

export interface MigrationRegistry {
  courseMap: Record<string, { faculty: string; folderName: string; semesterSession?: string }>;
  fileMap: Record<
    string,
    {
      faculty: string;
      courseFolder: string;
      category: string;
      component: string;
      semesterSession?: string;
    }
  >;
}

/**
 * Triggers a backend Apps Script migration for legacy Drive folders into canonical structure:
 * Faculty -> CourseName_CourseCode(Specialization) -> Category.
 */
export const migrateDriveFoldersToCanonicalStructure = async (
  scriptUrl: string,
  options?: { dryRun?: boolean; facultyNames?: string[]; registry?: MigrationRegistry },
): Promise<CanonicalMigrationSummary> => {
  if (isPlaceholderScriptUrl(scriptUrl)) {
    throw createDriveError(
      'Google Apps Script URL is missing. Configure it in Admin Settings before migration.',
      'MISSING_SCRIPT_URL',
      false,
    );
  }

  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      body: JSON.stringify({
        action: 'migrateCanonicalFolders',
        dryRun: options?.dryRun ?? true,
        facultyNames: options?.facultyNames || [],
        registry: options?.registry,
      }),
    });

    const data = await response.json();

    if (!response.ok || data?.status !== 'success') {
      throw createDriveError(
        data?.message || `Canonical migration failed with HTTP ${response.status}`,
        'MIGRATION_FAILED',
        response.status >= 500,
        response.status,
      );
    }

    return {
      migrated: Number(data.migrated || 0),
      skipped: Number(data.skipped || 0),
      errors: Number(data.errors || 0),
      dryRun: Boolean(data.dryRun),
      message: data.message,
      log: data.log,
    };
  } catch (err: any) {
    captureError(err, { source: 'drive.migrateCanonicalFolders' });
    if ((err as DriveSyncError)?.code) {
      throw err;
    }

    throw createDriveError(
      err?.message || 'Unexpected canonical migration failure.',
      'MIGRATION_UNKNOWN_ERROR',
      false,
    );
  }
};

// Deprecated UI Helpers (Kept to prevent breaking imports elsewhere)
export const initGoogleApi = async (_config: any) => {};
export const loginToGoogle = async () => {
  return 'deprectated';
};
export const createFolder = async (_name: string, _pId?: string) => {
  return '';
};
