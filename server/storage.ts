import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MAX_IMAGE_BYTES } from '../shared/constants.js';
import { config } from './config.js';

export class UploadValidationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = 'INVALID_IMAGE', statusCode = 400) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function ensureUploadDir(dir = config.uploadDir): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function saveValidatedLeafImage(
  dataUrl: string,
  declaredMime: string,
  uploadDir = config.uploadDir
): { imageUrl: string; storedPath: string; sizeBytes: number } {
  if (!MIME_TO_EXT[declaredMime]) {
    throw new UploadValidationError(
      'Unsupported image type. Allowed formats: JPEG, PNG, WebP.',
      'UNSUPPORTED_MIME_TYPE',
      400
    );
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new UploadValidationError(
      'Invalid image data URL encoding.',
      'INVALID_IMAGE_ENCODING',
      400
    );
  }

  const actualMime = match[1];
  if (actualMime !== declaredMime) {
    throw new UploadValidationError(
      'Image MIME type does not match encoded header.',
      'MIME_MISMATCH',
      400
    );
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    throw new UploadValidationError('Image file is empty.', 'EMPTY_IMAGE', 400);
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new UploadValidationError('Image exceeds maximum allowed size of 5 MB.', 'IMAGE_TOO_LARGE', 413);
  }
  if (!matchesMagicBytes(buffer, declaredMime)) {
    throw new UploadValidationError(
      'File contents do not match a valid JPEG, PNG, or WebP image.',
      'INVALID_IMAGE_SIGNATURE',
      400
    );
  }

  ensureUploadDir(uploadDir);
  const fileName = `${crypto.randomUUID()}${MIME_TO_EXT[declaredMime]}`;
  const storedPath = path.join(uploadDir, fileName);
  fs.writeFileSync(storedPath, buffer);

  return {
    imageUrl: `/uploads/${fileName}`,
    storedPath,
    sizeBytes: buffer.length,
  };
}

export function deleteStoredImage(imageUrl: string | null | undefined, uploadDir = config.uploadDir): void {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const baseName = path.basename(imageUrl);
  // Extra path-traversal guard
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(baseName)) return;
  const fullPath = path.resolve(uploadDir, baseName);
  if (!fullPath.startsWith(path.resolve(uploadDir))) return;
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Non-fatal cleanup error
    }
  }
}
