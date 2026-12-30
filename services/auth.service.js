const bcrypt = require('bcryptjs');
const { env } = require('../config/env');
const { logger } = require('../config/logger');
const {
  ERROR_CODES,
  ROLES,
  LOGIN_METHODS,
  USER_STATUS,
  ROLE_DASHBOARD_KEYS,
} = require('../config/constants');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { AuthAuditLog, AUDIT_EVENTS } = require('../models/AuthAuditLog');
const { CustomerProfile, CUSTOMER_SOURCES } = require('../models/CustomerProfile');
const { CustomerActivity, CUSTOMER_ACTIVITY_EVENTS } = require('../models/CustomerActivity');
const { generateCustomerId } = require('../utils/sequence');
const { normalizeMobile } = require('../utils/mobile');
const tokenService = require('./token.service');
const otpService = require('./otp.service');
const { OTP_PURPOSES } = require('../models/Otp');

// Precomputed dummy bcrypt hash so unknown identifiers still incur bcrypt comparison time
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('DummyPassword123!', 10);

// Tracks failed attempts for unknown identifiers so ACCOUNT_LOCKED behaves identically
const unknownIdentifierAttempts = new Map();

function recordUnknownAttempt(identifier) {
  const now = Date.now();
  const lockMs = env.LOGIN_LOCK_MINUTES * 60 * 1000;
  const entry = unknownIdentifierAttempts.get(identifier);

  if (entry && entry.lockedUntil && entry.lockedUntil > now) {
    throw new AppError(
      'Account temporarily locked due to too many failed attempts',
      429,
      ERROR_CODES.ACCOUNT_LOCKED
    );
  }

  const count = entry && (!entry.lockedUntil || entry.lockedUntil <= now) ? entry.count + 1 : 1;
  if (count >= env.LOGIN_MAX_FAILED) {
    unknownIdentifierAttempts.set(identifier, { count, lockedUntil: now + lockMs });
    throw new AppError(
      'Account temporarily locked due to too many failed attempts',
      429,
      ERROR_CODES.ACCOUNT_LOCKED
    );
  }

  unknownIdentifierAttempts.set(identifier, { count, lockedUntil: null });
}

function checkUnknownLocked(identifier) {
  const entry = unknownIdentifierAttempts.get(identifier);
  if (entry && entry.lockedUntil && entry.lockedUntil > Date.now()) {
    throw new AppError(
      'Account temporarily locked due to too many failed attempts',
      429,
      ERROR_CODES.ACCOUNT_LOCKED
    );
  }
}

function formatAuthUser(user) {
  return {
    id: user.id || user._id.toString(),
    name: user.name,
    role: user.role,
    permissions: user.permissions || [],
    customerId: user.customerId || null,
    email: user.email || null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

function buildLoginPayload(user, tokens, clientType) {
  const data = {
    user: formatAuthUser(user),
    accessToken: tokens.accessToken,
    dashboard: ROLE_DASHBOARD_KEYS[user.role],
  };

  if (clientType === 'mobile') {
    data.refreshToken = tokens.refreshToken;
  }

  return data;
}

async function loginWithPassword({ identifier, password, clientType, userAgent, ip }) {
  const trimmed = identifier.trim();
  const identifierLower = trimmed.toLowerCase();
  const identifierUpper = trimmed.toUpperCase();
  const normalizedMobile = normalizeMobile(trimmed);

  const orConditions = [
    { loginId: identifierLower },
    { email: identifierLower },
    { customerId: identifierUpper },
  ];
  if (normalizedMobile) {
    orConditions.push({ mobile: normalizedMobile });
  }

  const user = await User.findOne({
    $or: orConditions,
  }).select('+passwordHash');

  if (!user) {
    checkUnknownLocked(identifierLower);
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    await AuthAuditLog.create({
      event: AUDIT_EVENTS.LOGIN_FAILED,
      ip,
      userAgent,
      meta: { reason: 'unknown_identifier' },
    });
    recordUnknownAttempt(identifierLower);
    throw new AppError('Invalid credentials', 401, ERROR_CODES.INVALID_CREDENTIALS);
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(
      'Account temporarily locked due to too many failed attempts',
      429,
      ERROR_CODES.ACCOUNT_LOCKED
    );
  }

  const canUsePassword =
    user.status === USER_STATUS.ACTIVE &&
    user.loginMethod === LOGIN_METHODS.PASSWORD &&
    Boolean(user.passwordHash);

  const passwordValid = canUsePassword
    ? await bcrypt.compare(password, user.passwordHash)
    : await bcrypt.compare(password, DUMMY_PASSWORD_HASH).then(() => false);

  if (!canUsePassword || !passwordValid) {
    const updated = await User.findOneAndUpdate(
      { _id: user._id },
      { $inc: { failedLoginCount: 1 } },
      { new: true }
    );

    await AuthAuditLog.create({
      userId: user._id,
      event: AUDIT_EVENTS.LOGIN_FAILED,
      ip,
      userAgent,
      meta: {
        status: user.status,
        loginMethod: user.loginMethod,
      },
    });

    if (updated && updated.failedLoginCount >= env.LOGIN_MAX_FAILED) {
      const lockedUntil = new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60 * 1000);
      await User.updateOne({ _id: user._id }, { $set: { lockedUntil } });
      await AuthAuditLog.create({
        userId: user._id,
        event: AUDIT_EVENTS.ACCOUNT_LOCKED,
        ip,
        userAgent,
      });
      throw new AppError(
        'Account temporarily locked due to too many failed attempts',
        429,
        ERROR_CODES.ACCOUNT_LOCKED
      );
    }

    throw new AppError('Invalid credentials', 401, ERROR_CODES.INVALID_CREDENTIALS);
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }
  );

  const isCustomer2faRequired =
    env.NODE_ENV === 'test'
      ? process.env.CUSTOMER_LOGIN_OTP_REQUIRED === 'true'
      : env.CUSTOMER_LOGIN_OTP_REQUIRED;

  if (user.role === ROLES.CUSTOMER && isCustomer2faRequired) {
    await otpService.issueAndSendOtp({
      mobile: user.mobile,
      purpose: OTP_PURPOSES.CUSTOMER_2FA,
      shouldSendSms: true,
    });
    const challengeToken = tokenService.signChallengeToken(user);
    return {
      data: {
        otpRequired: true,
        challengeToken,
      },
      refreshToken: null,
      expiresAt: null,
    };
  }

  const tokens = await tokenService.createSessionAndTokens({
    user,
    clientType,
    userAgent,
    ip,
  });

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.LOGIN_SUCCESS,
    ip,
    userAgent,
    meta: { method: LOGIN_METHODS.PASSWORD, clientType },
  });

  return {
    data: buildLoginPayload(user, tokens, clientType),
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  };
}

function clearUnknownIdentifierLockouts() {
  unknownIdentifierAttempts.clear();
}

async function refreshSession({ rawRefreshToken, userAgent, ip }) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', 401, ERROR_CODES.TOKEN_INVALID);
  }

  const rotation = await tokenService.rotateRefreshToken({ rawRefreshToken, userAgent, ip });

  if (rotation.reuseDetected) {
    await AuthAuditLog.create({
      userId: rotation.userId,
      event: AUDIT_EVENTS.REFRESH_REUSE_DETECTED,
      ip,
      userAgent,
      meta: { familyId: rotation.familyId },
    });
    throw new AppError('Refresh token reuse detected', 401, ERROR_CODES.TOKEN_INVALID);
  }

  if (rotation.invalid) {
    throw new AppError('Invalid or expired refresh token', 401, ERROR_CODES.TOKEN_INVALID);
  }

  const user = await User.findById(rotation.userId);
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    await tokenService.revokeSessionFamily(rotation.userId, rotation.familyId);
    throw new AppError('Invalid or expired refresh token', 401, ERROR_CODES.TOKEN_INVALID);
  }

  const accessToken = tokenService.signAccessToken(user, rotation.familyId);

  return {
    clientType: rotation.clientType,
    refreshToken: rotation.refreshToken,
    expiresAt: rotation.expiresAt,
    data: {
      accessToken,
      ...(rotation.clientType === 'mobile' ? { refreshToken: rotation.refreshToken } : {}),
    },
  };
}

async function logout({ userId, sessionFamilyId, ip, userAgent }) {
  await tokenService.revokeSessionFamily(userId, sessionFamilyId);
  await AuthAuditLog.create({
    userId,
    actorId: userId,
    event: AUDIT_EVENTS.LOGOUT,
    ip,
    userAgent,
    meta: { familyId: sessionFamilyId },
  });
}

async function logoutAll({ userId, ip, userAgent }) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  await tokenService.revokeAllUserSessions(userId);
  await AuthAuditLog.create({
    userId,
    actorId: userId,
    event: AUDIT_EVENTS.LOGOUT_ALL,
    ip,
    userAgent,
  });
}

async function requestLoginOtp({ mobile }) {
  const user = await User.findOne({ mobile });
  const eligible = Boolean(
    user &&
      user.status === USER_STATUS.ACTIVE &&
      (user.loginMethod === LOGIN_METHODS.OTP || user.role === ROLES.CUSTOMER)
  );

  if (!eligible) {
    logger.warn('Login OTP skipped: user not found or not eligible for OTP login', {
      reason: !user ? 'user_not_found' : user.status !== USER_STATUS.ACTIVE ? 'user_inactive' : 'wrong_login_method',
    });
  }

  await otpService.issueAndSendOtp({
    mobile,
    purpose: OTP_PURPOSES.LOGIN,
    shouldSendSms: eligible,
  });

  return { message: 'If the mobile number is eligible, an OTP has been sent' };
}

async function verifyLoginOtp({ mobile, otp, clientType, userAgent, ip }) {
  await otpService.verifyOtp({
    mobile,
    purpose: OTP_PURPOSES.LOGIN,
    code: otp,
  });

  const user = await User.findOne({ mobile });
  if (
    !user ||
    user.status !== USER_STATUS.ACTIVE ||
    (user.loginMethod !== LOGIN_METHODS.OTP && user.role !== ROLES.CUSTOMER)
  ) {
    await AuthAuditLog.create({
      userId: user ? user._id : null,
      event: AUDIT_EVENTS.LOGIN_FAILED,
      ip,
      userAgent,
      meta: { method: LOGIN_METHODS.OTP, reason: 'ineligible_user' },
    });
    throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  const tokens = await tokenService.createSessionAndTokens({
    user,
    clientType,
    userAgent,
    ip,
  });

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.LOGIN_SUCCESS,
    ip,
    userAgent,
    meta: { method: LOGIN_METHODS.OTP, clientType },
  });

  return {
    data: buildLoginPayload(user, tokens, clientType),
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  };
}

async function ensureMobileEmailBinding({ mobile, email }) {
  const normalizedEmail = email ? email.trim().toLowerCase() : null;
  const query = normalizedEmail ? { $or: [{ mobile }, { email: normalizedEmail }] } : { mobile };
  const matches = await User.find(query).select('mobile email');

  for (const existing of matches) {
    const sameMobile = existing.mobile === mobile;
    const sameEmail = Boolean(normalizedEmail && existing.email === normalizedEmail);

    if (sameMobile && sameEmail) {
      throw new AppError(
        'An account with this mobile number and email address already exists. Please use Forgot password to recover your account.',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }

    if (sameMobile && normalizedEmail && existing.email !== normalizedEmail) {
      throw new AppError(
        'Mobile number is already registered with a different email address. Please use Forgot password if this is your account.',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }

    if (sameMobile && !normalizedEmail) {
      throw new AppError(
        'Mobile number is already registered. Please use Forgot password to access your account.',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }

    if (sameEmail && !sameMobile) {
      throw new AppError(
        'Email address is already registered with a different mobile number',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
  }
}

async function requestRegisterOtp({ mobile }) {
  await otpService.issueAndSendOtp({
    mobile,
    purpose: OTP_PURPOSES.REGISTER,
    shouldSendSms: true,
  });

  return { message: 'OTP sent for registration verification' };
}

async function verifyRegister({ mobile, email, otp, name, password, clientType, userAgent, ip }) {
  await otpService.verifyOtp({
    mobile,
    purpose: OTP_PURPOSES.REGISTER,
    code: otp,
  });

  await ensureMobileEmailBinding({ mobile, email });

  const customerId = await generateCustomerId();
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);

  let user;
  try {
    user = await User.create({
      name: name.trim(),
      role: ROLES.CUSTOMER,
      loginId: customerId.toLowerCase(),
      customerId,
      mobile,
      email: email.trim().toLowerCase(),
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions: [],
      status: USER_STATUS.ACTIVE,
      lastLoginAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        'Mobile number or email address is already registered',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }

  try {
    await CustomerProfile.create({
      userId: user._id,
      email: user.email || null,
      source: CUSTOMER_SOURCES.SELF,
      createdBy: null,
      updatedBy: null,
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id }).catch(() => {});
    throw err;
  }

  await CustomerActivity.create({
    customerUserId: user._id,
    event: CUSTOMER_ACTIVITY_EVENTS.CREATED,
    actorId: null,
    changes: [{ field: 'source', from: null, to: CUSTOMER_SOURCES.SELF }],
  });

  const tokens = await tokenService.createSessionAndTokens({
    user,
    clientType,
    userAgent,
    ip,
  });

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.REGISTERED,
    ip,
    userAgent,
    meta: { customerId, clientType },
  });

  return {
    data: buildLoginPayload(user, tokens, clientType),
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  };
}

async function verifyCustomer2fa({ challengeToken, otp, clientType, userAgent, ip }) {
  const payload = tokenService.verifyChallengeToken(challengeToken);
  const user = await User.findById(payload.sub);

  if (
    !user ||
    user.role !== ROLES.CUSTOMER ||
    user.status !== USER_STATUS.ACTIVE ||
    user.tokenVersion !== payload.tv
  ) {
    throw new AppError('Invalid or expired challenge token', 401, ERROR_CODES.TOKEN_INVALID);
  }

  await otpService.verifyOtp({
    mobile: user.mobile,
    purpose: OTP_PURPOSES.CUSTOMER_2FA,
    code: otp,
  });

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  const tokens = await tokenService.createSessionAndTokens({
    user,
    clientType,
    userAgent,
    ip,
  });

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.LOGIN_SUCCESS,
    ip,
    userAgent,
    meta: { method: 'PASSWORD_2FA', clientType },
  });

  return {
    data: buildLoginPayload(user, tokens, clientType),
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  };
}

const FORGOT_PASSWORD_ROLES = new Set([ROLES.SALES, ROLES.ACCOUNTANT, ROLES.CUSTOMER]);

async function changePassword({ userId, currentPassword, newPassword, clientType, userAgent, ip }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (user.loginMethod !== LOGIN_METHODS.PASSWORD || !user.passwordHash) {
    throw new AppError('Password login is not enabled for this account', 403, ERROR_CODES.FORBIDDEN);
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 401, ERROR_CODES.INVALID_CREDENTIALS);
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  user.mustChangePassword = false;
  user.tokenVersion += 1;
  user.failedLoginCount = 0;
  user.lockedUntil = null;
  await user.save();

  await tokenService.revokeAllUserSessions(user._id);

  const tokens = await tokenService.createSessionAndTokens({
    user,
    clientType,
    userAgent,
    ip,
  });

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.PASSWORD_CHANGED,
    ip,
    userAgent,
  });

  return {
    data: buildLoginPayload(user, tokens, clientType),
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresAt,
  };
}

async function requestForgotPasswordOtp({ mobile }) {
  const user = await User.findOne({ mobile });
  const eligible = Boolean(
    user &&
      user.status === USER_STATUS.ACTIVE &&
      user.loginMethod === LOGIN_METHODS.PASSWORD &&
      FORGOT_PASSWORD_ROLES.has(user.role)
  );

  await otpService.issueAndSendOtp({
    mobile,
    purpose: OTP_PURPOSES.RESET_PASSWORD,
    shouldSendSms: eligible,
  });

  return { message: 'If the mobile number is eligible, a reset OTP has been sent' };
}

async function resetForgotPassword({ mobile, otp, newPassword, ip, userAgent }) {
  await otpService.verifyOtp({
    mobile,
    purpose: OTP_PURPOSES.RESET_PASSWORD,
    code: otp,
  });

  const user = await User.findOne({ mobile }).select('+passwordHash');
  if (
    !user ||
    user.status !== USER_STATUS.ACTIVE ||
    user.loginMethod !== LOGIN_METHODS.PASSWORD ||
    !FORGOT_PASSWORD_ROLES.has(user.role)
  ) {
    throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
  }

  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  user.mustChangePassword = false;
  user.failedLoginCount = 0;
  user.lockedUntil = null;
  user.tokenVersion += 1;
  await user.save();

  await tokenService.revokeAllUserSessions(user._id);

  await AuthAuditLog.create({
    userId: user._id,
    actorId: user._id,
    event: AUDIT_EVENTS.PASSWORD_RESET,
    ip,
    userAgent,
    meta: { via: 'forgot-password' },
  });
}

module.exports = {
  formatAuthUser,
  buildLoginPayload,
  ensureMobileEmailBinding,
  loginWithPassword,
  requestLoginOtp,
  verifyLoginOtp,
  requestRegisterOtp,
  verifyRegister,
  verifyCustomer2fa,
  changePassword,
  requestForgotPasswordOtp,
  resetForgotPassword,
  refreshSession,
  logout,
  logoutAll,
  clearUnknownIdentifierLockouts,
};
