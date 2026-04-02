import { moderateAvatarFile } from './avatarModeration';
import { uploadPolicies, validateSingleFile } from './fileValidator';

const FACULTY_PHOTO_MAX_DIMENSION = 512;
const FACULTY_PHOTO_TARGET_BYTES = 220 * 1024;

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read the selected image file.'));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to process the selected image.'));
    image.src = src;
  });

const estimateDataUrlBytes = (dataUrl: string): number => {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.ceil((base64.length * 3) / 4);
};

export const prepareFacultyPhotoDataUrl = async (file: File): Promise<string> => {
  const validation = validateSingleFile(file, uploadPolicies.avatar, 'Faculty photo');
  if (!validation.ok) {
    throw new Error(validation.error || 'Invalid faculty photo.');
  }

  const moderation = await moderateAvatarFile(file);
  if (!moderation.allowed) {
    throw new Error(moderation.userMessage || 'Faculty photo was rejected.');
  }

  const sourceDataUrl = await readFileAsDataUrl(file);
  const image = await loadImage(sourceDataUrl);
  const scale = Math.min(
    1,
    FACULTY_PHOTO_MAX_DIMENSION / Math.max(image.width, image.height),
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Image processing is not available in this browser.');
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  let quality = mimeType === 'image/png' ? undefined : 0.86;
  let output = canvas.toDataURL(mimeType, quality);

  while (
    mimeType === 'image/jpeg' &&
    estimateDataUrlBytes(output) > FACULTY_PHOTO_TARGET_BYTES &&
    typeof quality === 'number' &&
    quality > 0.45
  ) {
    quality = Number((quality - 0.08).toFixed(2));
    output = canvas.toDataURL(mimeType, quality);
  }

  return output;
};
