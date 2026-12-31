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

const ALLOWED_PROFILE_PHOTO_TYPES = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const customerPhotoUploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxBytes,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_PROFILE_PHOTO_TYPES[file.mimetype]) {
      return cb(
        new AppError(
          'Profile photo must be a JPG, PNG, or WEBP image',
          422,
          ERROR_CODES.VALIDATION_ERROR
        )
      );
    }
    return cb(null, true);
  },
});

/**
 * Optional multipart/form-data upload under field "profilePhoto" for customer create/update.
 * Passes regular application/json requests straight through.
 */
function uploadCustomerPhoto(req, res, next) {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  customerPhotoUploader.single('profilePhoto')(req, res, (err) => {
    if (err) {
      if (err instanceof AppError) return next(err);
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `Profile photo exceeds maximum size of ${env.PRODUCT_IMAGE_MAX_MB}MB`,
            413,
            ERROR_CODES.FILE_TOO_LARGE
          )
        );
      }
      return next(new AppError(err.message || 'File upload failed', 400, ERROR_CODES.VALIDATION_ERROR));
    }

    if (req.body && typeof req.body.address === 'string') {
      const trimmed = req.body.address.trim();
      if (trimmed === '') {
        delete req.body.address;
      } else {
        try {
          req.body.address = JSON.parse(trimmed);
        } catch (_e) {
          return next(new AppError('address must be valid JSON', 422, ERROR_CODES.VALIDATION_ERROR));
        }
      }
    }

    return next();
  });
}

module.exports = {
  uploadProductImages,
  uploadCustomerPhoto,
  ALLOWED_PROFILE_PHOTO_TYPES,
};
