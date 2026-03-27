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

    if (import.meta.env.DEV) console.log(`Syncing ${fileName} to Google Drive (via Apps Script)...`);
    const base64Data = await toBase64(file);

    const response = await fetch(scriptUrl, {
      method: 'POST',
      body: JSON.stringify({
        action: 'save',
        fileData: base64Data,
        fileName,
        folderPath: path,
        mimeType: getMimeType(fileName),
        fileId: existingFileId,
      }),
    });

    let data: any = null;
    try {
      data = await response.json();
    } catch {
      data = null;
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
      if (import.meta.env.DEV) console.log(`Sync Successful. Drive File ID: ${data.fileId}`);
      return data.fileId;
    }

    const errorMessage = data?.message || 'Unknown error during Drive sync';
    throw createDriveError(errorMessage, 'SCRIPT_ERROR', false);
  } catch (err: any) {
    captureError(err, { source: 'drive.syncFile', fileName, path: path.join(' > ') });
    if ((err as DriveSyncError)?.code) {
      throw err;
    }

    if (err instanceof TypeError && err.message?.includes('Failed to fetch')) {
      throw createDriveError(
        'Drive sync network error. Verify connectivity and CORS in Apps Script deployment.',
        'NETWORK_ERROR',
        true,
      );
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

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await syncFile(file, fileName, path, scriptUrl, existingFileId);
    } catch (err: any) {
      const driveErr = (err as DriveSyncError)?.code
        ? (err as DriveSyncError)
        : createDriveError(err?.message || 'Drive sync failed.', 'UNKNOWN_SYNC_ERROR', false);

      lastError = driveErr;

      if (!driveErr.retryable || attempt === maxAttempts) {
        throw driveErr;
      }

      options.onRetry?.(attempt + 1, maxAttempts, driveErr);
      await sleep(getRetryDelay(attempt, baseDelayMs));
    }
  }

  throw lastError || createDriveError('Drive sync failed after retries.', 'RETRY_EXHAUSTED', false);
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

export interface CanonicalMigrationSummary {
  migrated: number;
  skipped: number;
  errors: number;
  dryRun: boolean;
  message?: string;
}

/**
 * Triggers a backend Apps Script migration for legacy Drive folders into canonical structure:
 * Faculty -> CourseName_CourseCode(Specialization) -> Category.
 */
export const migrateDriveFoldersToCanonicalStructure = async (
  scriptUrl: string,
  options?: { dryRun?: boolean },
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
