const { env } = require('../config/env');
const { logger } = require('../config/logger');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { sendError } = require('../utils/response');

/**
 * Converts known framework/library errors into a consistent AppError.
 */
function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return new AppError('Invalid JSON payload', 400, ERROR_CODES.INVALID_JSON);
  }

  if (err.name === 'CastError') {
    return new AppError('Invalid resource identifier', 400, ERROR_CODES.INVALID_ID);
  }

  if (err.code === 11000) {
    const fields = err.keyPattern ? Object.keys(err.keyPattern) : [];
    const detailMessage = fields.length > 0 ? `Duplicate value for: ${fields.join(', ')}` : undefined;
    return new AppError('Resource already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE, detailMessage);
  }

  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return new AppError('Validation failed', 422, ERROR_CODES.VALIDATION_ERROR, details);
  }

  if (err.name === 'TokenExpiredError') {
    return new AppError('Access token expired', 401, ERROR_CODES.TOKEN_EXPIRED);
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    return new AppError('Invalid token', 401, ERROR_CODES.TOKEN_INVALID);
  }

  return new AppError(
    env.NODE_ENV === 'production' ? 'Internal server error' : err.message || 'Internal server error',
    err.statusCode || 500,
    ERROR_CODES.INTERNAL_ERROR
  );
}

/**
 * Global Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  const appError = normalizeError(err);

  if (appError.statusCode >= 500) {
    logger.error('Unhandled server error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      code: appError.code,
      error: err,
    });
  } else {
    logger.warn('Request failed', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: appError.statusCode,
      code: appError.code,
      message: appError.message,
    });
  }

  return sendError(res, {
    statusCode: appError.statusCode,
    message: appError.message,
    code: appError.code,
    details: appError.details,
    requestId: req.requestId,
  });
}

module.exports = errorHandler;
