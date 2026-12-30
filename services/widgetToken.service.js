const crypto = require('crypto');
const { env } = require('../config/env');
const { ERROR_CODES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const Session = require('../models/Session');
const { WidgetToken } = require('../models/WidgetToken');

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

async function issueWidgetToken({ userId, sessionFamilyId, platform }) {
  const user = await User.findById(userId).select('tokenVersion status').lean();
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw new AppError('User not active', 401, ERROR_CODES.AUTH_REQUIRED);
  }

  // Revoke any prior active token in this same session family (one active per session)
  await WidgetToken.updateMany(
    { userId, sessionFamilyId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + env.WIDGET_TOKEN_DAYS * 24 * 60 * 60 * 1000);

  const doc = await WidgetToken.create({
    userId,
    sessionFamilyId,
    tokenHash,
    tokenVersion: user.tokenVersion,
    platform,
    expiresAt,
  });

  return {
    token: rawToken, // shown ONCE
    platform: doc.platform,
    expiresAt: doc.expiresAt,
  };
}

async function revokeWidgetToken({ userId, sessionFamilyId }) {
  await WidgetToken.updateMany(
    { userId, sessionFamilyId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  return { revoked: true };
}

async function verifyWidgetToken(rawToken) {
  if (!rawToken) {
    throw new AppError('Widget token required', 401, ERROR_CODES.WIDGET_TOKEN_INVALID);
  }
  const tokenHash = hashToken(rawToken);
  const doc = await WidgetToken.findOne({ tokenHash });
  if (!doc || doc.revokedAt) {
    throw new AppError('Invalid widget token', 401, ERROR_CODES.WIDGET_TOKEN_INVALID);
  }
  if (doc.expiresAt <= new Date()) {
    throw new AppError('Widget token expired', 401, ERROR_CODES.WIDGET_TOKEN_EXPIRED);
  }

  const [user, activeSession] = await Promise.all([
    User.findById(doc.userId).select('name role status tokenVersion permissions mobile').lean(),
    Session.findOne({
      userId: doc.userId,
      familyId: doc.sessionFamilyId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean(),
  ]);

  if (!user || user.status !== USER_STATUS.ACTIVE || user.tokenVersion !== doc.tokenVersion) {
    throw new AppError('Widget token no longer valid', 401, ERROR_CODES.WIDGET_TOKEN_INVALID);
  }
  if (!activeSession) {
    throw new AppError('Linked login session is no longer active', 401, ERROR_CODES.WIDGET_TOKEN_INVALID);
  }

  await WidgetToken.updateOne({ _id: doc._id }, { $set: { lastUsedAt: new Date() } });

  return {
    id: String(user._id),
    name: user.name,
    role: user.role,
    permissions: user.permissions || [],
    mobile: user.mobile,
    sessionFamilyId: doc.sessionFamilyId,
    isWidgetAuth: true,
  };
}

module.exports = {
  issueWidgetToken,
  revokeWidgetToken,
  verifyWidgetToken,
};
