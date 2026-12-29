const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ERROR_CODES, USER_STATUS } = require('../config/constants');
const User = require('../models/User');
const Session = require('../models/Session');
const { verifyAccessToken } = require('../services/token.service');

const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  '/api/v1/auth/me',
  '/api/v1/auth/change-password',
  '/api/v1/auth/logout',
]);

/**
 * Verifies Bearer access token, checks active user, tokenVersion, and active session family.
 * Enforces mustChangePassword restriction on protected routes.
 */
const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required', 401, ERROR_CODES.AUTH_REQUIRED);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication required', 401, ERROR_CODES.AUTH_REQUIRED);
  }

  const payload = verifyAccessToken(token);
  if (!payload || !payload.sub || !payload.sid || typeof payload.tv !== 'number') {
    throw new AppError('Invalid token', 401, ERROR_CODES.TOKEN_INVALID);
  }

  const user = await User.findById(payload.sub);
  if (!user || user.status !== USER_STATUS.ACTIVE || user.tokenVersion !== payload.tv) {
    throw new AppError('Invalid or expired session', 401, ERROR_CODES.TOKEN_INVALID);
  }

  const activeSession = await Session.findOne({
    userId: user._id,
    familyId: payload.sid,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!activeSession) {
    throw new AppError('Session has been revoked or expired', 401, ERROR_CODES.TOKEN_INVALID);
  }

  req.user = {
    id: user.id,
    name: user.name,
    role: user.role,
    permissions: user.permissions || [],
    customerId: user.customerId || null,
    email: user.email || null,
    mobile: user.mobile,
    mustChangePassword: Boolean(user.mustChangePassword),
    sessionFamilyId: payload.sid,
  };

  if (req.user.mustChangePassword) {
    const cleanPath = (req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
    if (!PASSWORD_CHANGE_ALLOWED_PATHS.has(cleanPath)) {
      throw new AppError(
        'Password change is required before accessing this resource',
        403,
        ERROR_CODES.PASSWORD_CHANGE_REQUIRED
      );
    }
  }

  next();
});

module.exports = authenticate;
