const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');

/**
 * Handles unmatched routes by forwarding a 404 AppError.
 */
function notFound(req, _res, next) {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, ERROR_CODES.NOT_FOUND));
}

module.exports = notFound;
