import multer from 'multer';
import { env } from '../config/env.js';
import { badRequest } from '../lib/errors.js';

const ALLOWED: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'audio/mpeg': ['.mp3'],
  'audio/mp4': ['.m4a'],
  'video/mp4': ['.mp4'],
  'text/plain': ['.txt'],
};

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? '';
    const exts = ALLOWED[file.mimetype];
    if (!exts || !exts.includes(ext)) return cb(badRequest(`File type not allowed: ${file.originalname}`));
    cb(null, true);
  },
});

/** Checks magic bytes for the most common formats so a renamed executable can't pass as a PDF/image. */
export function assertFileSignature(file: Express.Multer.File) {
  const b = file.buffer;
  const starts = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  const checks: Record<string, () => boolean> = {
    'application/pdf': () => starts(0x25, 0x50, 0x44, 0x46),
    'image/jpeg': () => starts(0xff, 0xd8, 0xff),
    'image/png': () => starts(0x89, 0x50, 0x4e, 0x47),
    'image/webp': () => starts(0x52, 0x49, 0x46, 0x46),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': () => starts(0x50, 0x4b),
  };
  const check = checks[file.mimetype];
  if (check && !check()) throw badRequest(`File content does not match its type: ${file.originalname}`);
}
