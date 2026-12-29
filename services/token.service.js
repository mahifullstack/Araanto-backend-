const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const Session = require('../models/Session');

const REFRESH_COOKIE_NAME = 'refreshToken';

function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

function signAccessToken(user, familyId) {
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      role: user.role,
      sid: familyId,
      tv: user.tokenVersion,
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_ACCESS_EXPIRES,
    }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  });
}

function signChallengeToken(user) {
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      type: 'CUSTOMER_2FA',
      tv: user.tokenVersion,
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '5m',
    }
  );
}

function verifyChallengeToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  });
  if (payload.type !== 'CUSTOMER_2FA') {
    const err = new Error('Invalid challenge token');
    err.name = 'JsonWebTokenError';
    throw err;
  }
  return payload;
}

function getClientType(req) {
  const header = req.headers['x-client-type'];
  if (typeof header === 'string' && header.trim().toLowerCase() === 'mobile') {
    return 'mobile';
  }
  return 'web';
}

function computeRefreshExpiry(clientType) {
  const days = clientType === 'mobile' ? env.REFRESH_TOKEN_DAYS_MOBILE : env.REFRESH_TOKEN_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function createSessionAndTokens({ user, clientType = 'web', userAgent = '', ip = '' }) {
  const familyId = crypto.randomUUID();
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const expiresAt = computeRefreshExpiry(clientType);

  await Session.create({
    userId: user._id,
    familyId,
    tokenHash,
    clientType,
    userAgent: userAgent || '',
    ip: ip || '',
    expiresAt,
  });

  const accessToken = signAccessToken(user, familyId);

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    familyId,
    expiresAt,
  };
}

function setRefreshCookie(res, refreshToken, expiresAt) {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
  });
}

async function rotateRefreshToken({ rawRefreshToken, userAgent = '', ip = '' }) {
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const now = new Date();

  const rotatedSession = await Session.findOneAndUpdate(
    {
      tokenHash,
      rotatedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { rotatedAt: now } },
    { new: true }
  );

  if (!rotatedSession) {
    const existing = await Session.findOne({ tokenHash });
    if (existing && existing.rotatedAt) {
      await Session.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: now } }
      );
      return { reuseDetected: true, familyId: existing.familyId, userId: existing.userId };
    }
    return { invalid: true };
  }

  const newRawToken = generateRefreshToken();
  const newTokenHash = hashRefreshToken(newRawToken);
  const expiresAt = computeRefreshExpiry(rotatedSession.clientType);

  await Session.create({
    userId: rotatedSession.userId,
    familyId: rotatedSession.familyId,
    tokenHash: newTokenHash,
    clientType: rotatedSession.clientType,
    userAgent: userAgent || rotatedSession.userAgent || '',
    ip: ip || rotatedSession.ip || '',
    expiresAt,
  });

  return {
    reuseDetected: false,
    invalid: false,
    userId: rotatedSession.userId,
    familyId: rotatedSession.familyId,
    clientType: rotatedSession.clientType,
    refreshToken: newRawToken,
    expiresAt,
  };
}

async function revokeSessionFamily(userId, familyId) {
  await Session.updateMany(
    { userId, familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

async function revokeAllUserSessions(userId) {
  await Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

module.exports = {
  REFRESH_COOKIE_NAME,
  hashRefreshToken,
  generateRefreshToken,
  signAccessToken,
  verifyAccessToken,
  signChallengeToken,
  verifyChallengeToken,
  getClientType,
  computeRefreshExpiry,
  createSessionAndTokens,
  rotateRefreshToken,
  revokeSessionFamily,
  revokeAllUserSessions,
  setRefreshCookie,
  clearRefreshCookie,
};
