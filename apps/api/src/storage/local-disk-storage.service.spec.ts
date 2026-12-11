import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  detectImageTypeFromMagicBytes,
  LocalDiskStorageService,
} from './local-disk-storage.service';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('LocalDiskStorageService', () => {
  let tempDir: string;
  let service: LocalDiskStorageService;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dexa-storage-test-'));
    const configService = {
      get: (key: string) => {
        if (key === 'UPLOAD_DIR') return tempDir;
        if (key === 'MAX_UPLOAD_SIZE_MB') return '5';
        return undefined;
      },
    } as ConfigService;
    service = new LocalDiskStorageService(configService);
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('detects PNG, JPEG, and WebP magic bytes and rejects plain text', () => {
    expect(detectImageTypeFromMagicBytes(VALID_PNG)).toEqual({
      mimeType: 'image/png',
      ext: '.png',
    });
    expect(detectImageTypeFromMagicBytes(VALID_JPEG)).toEqual({
      mimeType: 'image/jpeg',
      ext: '.jpg',
    });
    expect(detectImageTypeFromMagicBytes(VALID_WEBP)).toEqual({
      mimeType: 'image/webp',
      ext: '.webp',
    });
    expect(detectImageTypeFromMagicBytes(Buffer.from('not-an-image-file'))).toBeNull();
  });

  it('saves, reads, and deletes a valid PNG image', async () => {
    const saved = await service.saveImage(
      { buffer: VALID_PNG, mimetype: 'image/png', size: VALID_PNG.length },
      'attendances',
    );

    expect(saved.key).toMatch(/^attendances\/\d{4}-\d{2}\/.+\.png$/);
    expect(saved.mimeType).toBe('image/png');

    const { stream, mimeType } = await service.getReadStream(saved.key);
    expect(mimeType).toBe('image/png');
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks)).toEqual(VALID_PNG);

    await service.delete(saved.key);
    await expect(service.getReadStream(saved.key)).rejects.toThrow(NotFoundException);
  });

  it('rejects files larger than MAX_UPLOAD_SIZE_MB', async () => {
    const oversized = Buffer.concat([VALID_PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    await expect(
      service.saveImage(
        { buffer: oversized, mimetype: 'image/png', size: oversized.length },
        'attendances',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects spoofed image files with invalid magic bytes', async () => {
    const spoofed = Buffer.from('<html><script>alert(1)</script></html>');
    await expect(
      service.saveImage(
        { buffer: spoofed, mimetype: 'image/png', size: spoofed.length },
        'attendances',
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
