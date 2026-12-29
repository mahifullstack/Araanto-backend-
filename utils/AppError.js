const { ERROR_CODES, ERROR_HTTP_STATUS } = require('../config/constants');

/**
 * Operational application error with HTTP status code, machine error code, and optional details.
 */
class AppError extends Error {
  constructor(
    message,
    statusCode = 500,
    code = ERROR_CODES.INTERNAL_ERROR,
    details = undefined
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode || ERROR_HTTP_STATUS[code] || 500;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
