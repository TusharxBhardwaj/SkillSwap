import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ValidationError } from '../middleware/errorHandler.js';

export interface StorageProvider {
  saveAvatar(userId: string, buffer: Buffer): Promise<string>;
}

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

export class LocalDiskStorage implements StorageProvider {
  private readonly baseDir: string;

  constructor(uploadDir: string) {
    this.baseDir = path.resolve(uploadDir);
  }

  async saveAvatar(userId: string, buffer: Buffer): Promise<string> {
    let metadata: sharp.Metadata;
    try {
      metadata = await sharp(buffer).metadata();
    } catch {
      throw new ValidationError('Uploaded file is not a valid image');
    }

    if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
      throw new ValidationError('Avatar must be a JPEG, PNG, or WebP image');
    }

    const avatarsDir = path.join(this.baseDir, 'avatars');
    await fs.mkdir(avatarsDir, { recursive: true });

    const filename = `${userId}-${Date.now()}.webp`;
    const filePath = path.join(avatarsDir, filename);

    // Resize to 256x256 cover and re-encode as WebP (strips EXIF/metadata)
    await sharp(buffer)
      .rotate()
      .resize(256, 256, { fit: 'cover' })
      .webp({ quality: 82 })
      .toFile(filePath);

    return `/uploads/avatars/${filename}`;
  }
}
