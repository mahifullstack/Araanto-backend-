const AppError = require('../utils/AppError');
const { ERROR_CODES, ROLES } = require('../config/constants');

/**
 * Restricts route access to users whose role is in allowedRoles.
 */
function authorize(...allowedRoles) {
  return function authorizeMiddleware(req, _res, next) {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN));
    }
    return next();
  };
}

/**
 * Restricts route access to users who hold the required permission key.
 * SUPER_ADMIN passes every permission check.
 */
function requirePermission(permissionKey) {
  return function requirePermissionMiddleware(req, _res, next) {
    if (!req.user) {
      return next(new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN));
    }

    if (req.user.role === ROLES.SUPER_ADMIN) {
      return next();
    }

    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (!perms.includes(permissionKey)) {
      return next(new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN));
    }

    return next();
  };
}

module.exports = {
  authorize,
  requirePermission,
};
