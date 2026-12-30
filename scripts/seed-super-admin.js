const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { env } = require('../config/env');
const connectDB = require('../config/db');
const { logger } = require('../config/logger');
const { ROLES, LOGIN_METHODS, USER_STATUS } = require('../config/constants');
const User = require('../models/User');
const Session = require('../models/Session');
const { AuthAuditLog, AUDIT_EVENTS } = require('../models/AuthAuditLog');
const { normalizeMobile } = require('../utils/mobile');

const LOGIN_ID_REGEX = /^(?!cus-)[a-z0-9._-]{4,30}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates Super Admin seed inputs from environment without any fallback password.
 */
function validateSeedConfig(seedConfig) {
  const loginId = (seedConfig.SUPER_ADMIN_LOGIN_ID || '').trim().toLowerCase();
  const name = (seedConfig.SUPER_ADMIN_NAME || '').trim();
  const mobile = normalizeMobile(seedConfig.SUPER_ADMIN_MOBILE || '');
  const email = (seedConfig.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = seedConfig.SUPER_ADMIN_PASSWORD || '';

  if (!LOGIN_ID_REGEX.test(loginId)) {
    throw new Error(
      'SUPER_ADMIN_LOGIN_ID must be 4-30 chars (a-z, 0-9, ., _, -) and not start with "cus-"'
    );
  }
  if (name.length < 2 || name.length > 100) {
    throw new Error('SUPER_ADMIN_NAME must be between 2 and 100 characters');
  }
  if (!mobile) {
    throw new Error('SUPER_ADMIN_MOBILE must be a valid Indian mobile number');
  }
  if (email && !EMAIL_REGEX.test(email)) {
    throw new Error('SUPER_ADMIN_EMAIL must be a valid email address');
  }
  if (!PASSWORD_REGEX.test(password)) {
    throw new Error(
      'SUPER_ADMIN_PASSWORD must be 8-64 characters and contain at least one letter and one number'
    );
  }

  return { loginId, name, mobile, email: email || undefined, password };
}

/**
 * Idempotently creates the first SUPER_ADMIN or resets their password with --reset-password.
 */
async function seedSuperAdmin({ resetPassword = false, config = env } = {}) {
  const existing = await User.findOne({ role: ROLES.SUPER_ADMIN });

  if (existing && !resetPassword) {
    const configEmail = (config.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
    if (configEmail && !existing.email) {
      if (!EMAIL_REGEX.test(configEmail)) {
        throw new Error('SUPER_ADMIN_EMAIL must be a valid email address');
      }
      existing.email = configEmail;
      await existing.save();
      return { action: 'email_updated', user: existing };
    }
    return { action: 'exists', user: existing };
  }

  const { loginId, name, mobile, email, password } = validateSeedConfig(config);
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS || 12);

  if (existing && resetPassword) {
    existing.passwordHash = passwordHash;
    if (email && !existing.email) {
      existing.email = email;
    }
    existing.failedLoginCount = 0;
    existing.lockedUntil = null;
    existing.mustChangePassword = false;
    existing.tokenVersion += 1;
    await existing.save();

    await Session.updateMany(
      { userId: existing._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await AuthAuditLog.create({
      userId: existing._id,
      actorId: existing._id,
      event: AUDIT_EVENTS.PASSWORD_RESET,
      meta: { via: 'seed-script' },
    });

    return { action: 'password_reset', user: existing };
  }

  const created = await User.create({
    name,
    role: ROLES.SUPER_ADMIN,
    loginId,
    mobile,
    ...(email ? { email } : {}),
    passwordHash,
    loginMethod: LOGIN_METHODS.PASSWORD,
    permissions: [],
    status: USER_STATUS.ACTIVE,
    mustChangePassword: false,
  });

  await AuthAuditLog.create({
    userId: created._id,
    actorId: created._id,
    event: AUDIT_EVENTS.USER_CREATED,
    meta: { via: 'seed-script', role: ROLES.SUPER_ADMIN },
  });

  return { action: 'created', user: created };
}

async function main() {
  const resetPassword = process.argv.includes('--reset-password');

  try {
    await connectDB();
    const result = await seedSuperAdmin({ resetPassword, config: env });
    logger.info('Super Admin seed completed', {
      action: result.action,
      userId: result.user.id,
      loginId: result.user.loginId,
    });
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    logger.error('Super Admin seed failed', { error });
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  seedSuperAdmin,
  validateSeedConfig,
};
