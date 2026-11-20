import multer from 'multer';
import path from 'path';
import { AppError } from '../error/AppError.js';
import { httpStatus } from '../http/response.js';

const ALLOWED_IMAGE_RE = /jpeg|jpg|png|webp|gif/;

export const thumbnailUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const extOk = ALLOWED_IMAGE_RE.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = ALLOWED_IMAGE_RE.test(file.mimetype);
    if (extOk && mimeOk) return cb(null, true);
    cb(new AppError('Only images are allowed (jpeg, jpg, png, webp, gif)', httpStatus.BAD_REQUEST));
  },
});

