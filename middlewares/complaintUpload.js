const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const multer = require('multer');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');

const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'araanto-complaint-uploads');

function ensureTempDir() {
  fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });
}

const diskStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    try {
      ensureTempDir();
      cb(null, TEMP_UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename(_req, _file, cb) {
    cb(null, `${crypto.randomUUID()}.tmp`);
  },
});

const maxFileMb = Math.max(env.PHOTO_MAX_MB, env.AUDIO_MAX_MB, env.VIDEO_MAX_MB);

const uploader = multer({
  storage: diskStorage,
  limits: {
    fileSize: maxFileMb * 1024 * 1024,
    files: env.COMPLAINT_MAX_PHOTOS + env.COMPLAINT_MAX_AUDIOS + env.COMPLAINT_MAX_VIDEOS,
  },
});

function cleanupTempFiles(filesByField) {
  if (!filesByField) return;
  const all = Object.values(filesByField).flat();
  for (const file of all) {
    if (file?.path) {
      fs.unlink(file.path, () => {});
    }
  }
}

/**
 * Streams multipart complaint media (photos, audios, videos) to a temp directory.
 */
function uploadComplaintMedia(req, res, next) {
  uploader.fields([
    { name: 'photos', maxCount: env.COMPLAINT_MAX_PHOTOS },
    { name: 'audios', maxCount: env.COMPLAINT_MAX_AUDIOS },
    { name: 'videos', maxCount: env.COMPLAINT_MAX_VIDEOS },
  ])(req, res, (err) => {
    if (!err) {
      return next();
    }

    cleanupTempFiles(req.files);

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `Uploaded file exceeds maximum allowed size (${maxFileMb}MB)`,
            413,
            ERROR_CODES.FILE_TOO_LARGE
          )
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError('Attachment count limit exceeded', 409, ERROR_CODES.ATTACHMENT_LIMIT_REACHED)
        );
      }
    }

    return next(new AppError(err.message || 'Upload failed', 400, ERROR_CODES.VALIDATION_ERROR));
  });
}

module.exports = {
  uploadComplaintMedia,
  cleanupTempFiles,
  TEMP_UPLOAD_DIR,
};
