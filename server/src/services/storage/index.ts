import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../../config/env.js';

export interface StorageDriver {
  name: 'local' | 's3';
  save(key: string, data: Buffer, mimeType: string): Promise<void>;
  read(key: string): Promise<Readable>;
  remove(key: string): Promise<void>;
}

const uploadRoot = path.resolve(env.UPLOAD_DIR);

const local: StorageDriver = {
  name: 'local',
  async save(key, data) {
    const file = safePath(key);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await fs.promises.writeFile(file, data);
  },
  async read(key) {
    return fs.createReadStream(safePath(key));
  },
  async remove(key) {
    await fs.promises.rm(safePath(key), { force: true });
  },
};

function safePath(key: string) {
  const p = path.resolve(uploadRoot, key);
  if (!p.startsWith(uploadRoot + path.sep)) throw new Error('Invalid storage key');
  return p;
}

let s3Client: S3Client | null = null;
const s3 = (): S3Client =>
  (s3Client ??= new S3Client({
    region: env.S3_REGION || 'auto',
    endpoint: env.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(env.S3_ENDPOINT),
    credentials:
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
        : undefined,
  }));

const cloud: StorageDriver = {
  name: 's3',
  async save(key, data, mimeType) {
    await s3().send(
      new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: data, ContentType: mimeType, ServerSideEncryption: env.S3_ENDPOINT ? undefined : 'AES256' }),
    );
  },
  async read(key) {
    const out = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    return out.Body as Readable;
  },
  async remove(key) {
    await s3().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  },
};

const drivers = { local, s3: cloud };
export const storage: StorageDriver = drivers[env.STORAGE_DRIVER];
export const driverFor = (name: string): StorageDriver => drivers[name as 'local' | 's3'] ?? storage;

/** Random, non-guessable key; the original filename is never used on disk. */
export function newStorageKey(folder: string, originalName: string) {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
  const d = new Date();
  return `${folder}/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}${ext}`;
}
