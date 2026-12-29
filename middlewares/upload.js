const multer = require('multer');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');

const maxBytes = env.PRODUCT_IMAGE_MAX_MB * 1024 * 1024;

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxBytes,
    files: env.PRODUCT_MAX_IMAGES,
  },
});

/**
 * Handles multipart/form-data upload under field "images" and maps multer errors to AppError.
 */
function uploadProductImages(req, res, next) {
  uploader.array('images', env.PRODUCT_MAX_IMAGES)(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `Image exceeds maximum size of ${env.PRODUCT_IMAGE_MAX_MB}MB`,
            413,
            ERROR_CODES.FILE_TOO_LARGE
          )
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError(
            `At most ${env.PRODUCT_MAX_IMAGES} images can be uploaded per request`,
            409,
            ERROR_CODES.IMAGE_LIMIT_REACHED
          )
        );
      }
    }

    return next(new AppError(err.message || 'File upload failed', 400, ERROR_CODES.VALIDATION_ERROR));
  });
}

module.exports = {
  uploadProductImages,
};
