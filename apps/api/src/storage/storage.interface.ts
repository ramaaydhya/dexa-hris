import { Readable } from 'stream';

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

export interface UploadedImageInput {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}

export interface StoredFileResult {
  key: string;
  mimeType: string;
  size: number;
}

export interface FileStreamResult {
  stream: Readable;
  mimeType: string;
}

export interface StorageService {
  saveImage(file: UploadedImageInput, folder: string): Promise<StoredFileResult>;
  getReadStream(key: string): Promise<FileStreamResult>;
  delete(key: string): Promise<void>;
}
