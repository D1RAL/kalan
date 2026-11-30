import type { InlineImage } from '../ai/types';

/**
 * Longest side, in pixels, of a photo sent to the model. A phone photo (~4000 px, 3-5 MB) is
 * scaled down: handwriting stays readable, and a cloud upload shrinks about tenfold.
 */
export const MAX_IMAGE_SIDE = 1600;

/** Photos read in one import (notebook pages). */
export const MAX_PHOTOS = 6;

export class ImageImportError extends Error {
  readonly code = 'invalid';

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ImageImportError';
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  // Chunked: spreading a whole photo into String.fromCharCode overflows the call stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Decodes a photo (JPEG, PNG, WebP…), applies its EXIF orientation, scales it down and re-encodes
 * it as JPEG, one of the two image types Chrome's on-device model accepts through the SDK.
 *
 * @throws ImageImportError if the browser cannot decode the file.
 */
export async function prepareImage(file: Blob, maxSide = MAX_IMAGE_SIDE): Promise<InlineImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (cause) {
    throw new ImageImportError('The browser could not decode this image', { cause });
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new ImageImportError('Canvas 2D is not available');
  // White background: transparent PNG areas would otherwise turn black in the JPEG.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return { mimeType: 'image/jpeg', data: await toBase64(jpeg) };
}
