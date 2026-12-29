const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');

/**
 * Validates req[source] against a Zod schema and replaces req[source] with parsed output.
 */
function validate(schema, source = 'body') {
  return function validateMiddleware(req, _res, next) {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(
        new AppError('Validation failed', 422, ERROR_CODES.VALIDATION_ERROR, details)
      );
    }

    req[source] = result.data;
    return next();
  };
}

module.exports = validate;
