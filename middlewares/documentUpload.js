const multer = require('multer');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.DOCUMENT_MAX_MB * 1024 * 1024,
    files: env.DOCUMENT_MAX_PER_UPLOAD,
  },
});

function handleMulterError(err, _req, _res, next) {
  if (!err) return next();
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(`File exceeds ${env.DOCUMENT_MAX_MB} MB limit`, 413, ERROR_CODES.FILE_TOO_LARGE));
    }
    return next(new AppError(err.message, 422, ERROR_CODES.VALIDATION_ERROR));
  }
  return next(err);
}

const uploadDocuments = (req, res, next) => {
  upload.array('files', env.DOCUMENT_MAX_PER_UPLOAD)(req, res, (err) => handleMulterError(err, req, res, next));
};

const uploadSingleDocument = (req, res, next) => {
  upload.single('file')(req, res, (err) => handleMulterError(err, req, res, next));
};

module.exports = { uploadDocuments, uploadSingleDocument };
