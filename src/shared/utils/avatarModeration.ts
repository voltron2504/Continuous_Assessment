export interface AvatarModerationResult {
  allowed: boolean;
  userMessage?: string;
  reasonCode?: string;
  reason?: string;
}

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

export const moderateAvatarFile = async (file: File): Promise<AvatarModerationResult> => {
  if (!file.type.startsWith('image/')) {
    return {
      allowed: false,
      userMessage: 'Please upload a valid image file.',
      reasonCode: 'INVALID_TYPE',
      reason: 'File is not an image.',
    };
  }

  if (file.size > AVATAR_MAX_BYTES) {
    return {
      allowed: false,
      userMessage: 'Avatar is too large. Please upload a smaller image (max 5 MB).',
      reasonCode: 'SIZE_LIMIT',
      reason: 'Avatar exceeds allowed size.',
    };
  }

  return {
    allowed: true,
    reasonCode: 'OK',
    reason: 'Avatar accepted.',
  };
};
