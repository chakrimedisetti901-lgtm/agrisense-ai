import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from '@shared/constants';
import type { LeafImagePayload } from '@shared/schemas';

export async function processLeafImageFile(file: File): Promise<LeafImagePayload> {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw new Error('Please upload a JPEG, PNG, or WebP image file.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is larger than 5 MB. Please choose a smaller photo.');
  }

  const rawDataUrl = await readAsDataUrl(file);

  // Compress large images (> 650 KB) on-device to speed up low-bandwidth field uploads
  if (file.size > 650 * 1024 && typeof document !== 'undefined') {
    try {
      const compressed = await compressImage(rawDataUrl, file.type as LeafImagePayload['mimeType'], 1280, 0.8);
      if (compressed.sizeBytes < file.size && compressed.sizeBytes <= MAX_IMAGE_BYTES) {
        return {
          ...compressed,
          fileName: file.name,
        };
      }
    } catch {
      // Fallback safely to original validated image data
    }
  }

  return {
    dataUrl: rawDataUrl,
    mimeType: file.type as LeafImagePayload['mimeType'],
    sizeBytes: file.size,
    fileName: file.name,
  };
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.floor((base64.length * 3) / 4);
}

function compressImage(
  srcDataUrl: string,
  mimeType: LeafImagePayload['mimeType'],
  maxDim: number,
  quality: number
): Promise<{ dataUrl: string; mimeType: LeafImagePayload['mimeType']; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas not available'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      // Keep original MIME type so magic bytes & server validation always agree
      const outMime = mimeType === 'image/png' ? 'image/png' : mimeType;
      const dataUrl = canvas.toDataURL(outMime, quality);
      resolve({
        dataUrl,
        mimeType: outMime,
        sizeBytes: estimateBase64Bytes(dataUrl),
      });
    };
    img.onerror = () => reject(new Error('Failed to decode image for compression'));
    img.src = srcDataUrl;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
