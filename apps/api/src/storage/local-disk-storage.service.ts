import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  getRequiredConfig,
  getRequiredNumberConfig,
} from '../common/config/env.validation';
import {
  FileStreamResult,
  StorageService,
  StoredFileResult,
  UploadedImageInput,
} from './storage.interface';

interface DetectedImageType {
  mimeType: string;
  ext: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function detectImageTypeFromMagicBytes(buffer: Buffer): DetectedImageType | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: '.png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: '.webp' };
  }

  return null;
}

@Injectable()
export class LocalDiskStorageService implements StorageService {
  private readonly baseDir: string;
  private readonly maxBytes: number;

  constructor(private readonly configService: ConfigService) {
    const configuredDir = getRequiredConfig(this.configService, 'UPLOAD_DIR');
    this.baseDir = path.resolve(configuredDir);
    const maxMb = getRequiredNumberConfig(this.configService, 'MAX_UPLOAD_SIZE_MB');
    this.maxBytes = maxMb * 1024 * 1024;
  }

  async saveImage(file: UploadedImageInput, folder: string): Promise<StoredFileResult> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Foto bukti WFH wajib diunggah.');
    }

    if (file.size > this.maxBytes || file.buffer.length > this.maxBytes) {
      const maxMb = Math.round(this.maxBytes / (1024 * 1024));
      throw new BadRequestException(`Ukuran foto maksimal ${maxMb} MB.`);
    }

    const detected = detectImageTypeFromMagicBytes(file.buffer);
    if (!detected) {
      throw new BadRequestException('Format foto harus berupa JPEG, PNG, atau WebP yang valid.');
    }

    const now = new Date();
    const monthFolder = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const fileName = `${crypto.randomUUID()}${detected.ext}`;
    const key = path.posix.join(safeFolder, monthFolder, fileName);

    const absolutePath = this.resolveSafePath(key);
    await fs.promises.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.promises.writeFile(absolutePath, file.buffer);

    return {
      key,
      mimeType: detected.mimeType,
      size: file.buffer.length,
    };
  }

  async getReadStream(key: string): Promise<FileStreamResult> {
    const absolutePath = this.resolveSafePath(key);
    try {
      await fs.promises.access(absolutePath, fs.constants.R_OK);
    } catch {
      throw new NotFoundException('File foto tidak ditemukan.');
    }

    const ext = path.extname(absolutePath).toLowerCase();
    const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const stream = fs.createReadStream(absolutePath);
    return { stream, mimeType };
  }

  async delete(key: string): Promise<void> {
    try {
      const absolutePath = this.resolveSafePath(key);
      await fs.promises.unlink(absolutePath);
    } catch {
      // Ignore missing files on cleanup
    }
  }

  private resolveSafePath(key: string): string {
    const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, '');
    const resolved = path.resolve(this.baseDir, normalized);
    if (!resolved.startsWith(this.baseDir + path.sep) && resolved !== this.baseDir) {
      throw new BadRequestException('Lokasi file tidak valid.');
    }
    return resolved;
  }
}
