export interface FileValidationPolicy {
  maxBytes: number;
  allowedExtensions: string[];
  allowedMimePrefixes?: string[];
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

export const MB = 1024 * 1024;

export const uploadPolicies = {
  notes: {
    maxBytes: 50 * MB,
    allowedExtensions: [
      'pdf',
      'doc',
      'docx',
      'png',
      'jpg',
      'jpeg',
      'webp',
      'heic',
      'heif',
      'gif',
      'bmp',
      'tiff',
    ],
    allowedMimePrefixes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument',
      'image/',
    ],
  } as FileValidationPolicy,
  gradingDocument: {
    maxBytes: 50 * MB,
    allowedExtensions: ['pdf', 'png', 'jpg', 'jpeg'],
    allowedMimePrefixes: ['application/pdf', 'image/'],
  } as FileValidationPolicy,
  avatar: {
    maxBytes: 5 * MB,
    allowedExtensions: ['png', 'jpg', 'jpeg', 'webp'],
    allowedMimePrefixes: ['image/'],
  } as FileValidationPolicy,
  brandingImage: {
    maxBytes: 10 * MB,
    allowedExtensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'],
    allowedMimePrefixes: ['image/'],
  } as FileValidationPolicy,
};

// Apps Script HTTP POST body limit is ~50MB; base64 encoding adds ~33% overhead, so 50MB raw is the ceiling.
export const APPS_SCRIPT_EFFECTIVE_MAX_BYTES = Math.floor(50 * MB);

const getExtension = (name: string): string => {
  const ext = name.toLowerCase().split('.').pop();
  return ext || '';
};

const isAllowedType = (file: File, policy: FileValidationPolicy): boolean => {
  const ext = getExtension(file.name);
  const extAllowed = policy.allowedExtensions.includes(ext);
  if (!policy.allowedMimePrefixes || policy.allowedMimePrefixes.length === 0) {
    return extAllowed;
  }
  const mimeAllowed = policy.allowedMimePrefixes.some((prefix) => file.type.startsWith(prefix));
  return extAllowed && mimeAllowed;
};

export const formatBytes = (bytes: number): string => {
  if (bytes >= MB) return `${(bytes / MB).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
};

export const validateSingleFile = (
  file: File,
  policy: FileValidationPolicy,
  label: string,
): ValidationResult => {
  if (!isAllowedType(file, policy)) {
    return {
      ok: false,
      error: `${label} must be one of: ${policy.allowedExtensions.join(', ')}.`,
    };
  }

  if (file.size > policy.maxBytes) {
    return {
      ok: false,
      error: `${label} exceeds ${formatBytes(policy.maxBytes)}.`,
    };
  }

  return { ok: true };
};

export const validateManyFiles = (
  files: File[],
  policy: FileValidationPolicy,
  label: string,
): ValidationResult => {
  for (const file of files) {
    const result = validateSingleFile(file, policy, `${label} (${file.name})`);
    if (!result.ok) return result;
  }
  return { ok: true };
};

export const validateAppsScriptPayloadSize = (
  fileSizeBytes: number,
  maxBytes: number = APPS_SCRIPT_EFFECTIVE_MAX_BYTES,
): ValidationResult => {
  if (fileSizeBytes > maxBytes) {
    return {
      ok: false,
      error: `File is too large for current upload transport. Effective limit is ${formatBytes(maxBytes)}.`,
    };
  }
  return { ok: true };
};
