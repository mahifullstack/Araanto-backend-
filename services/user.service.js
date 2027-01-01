const bcrypt = require('bcryptjs');
const { env } = require('../config/env');
const {
  ERROR_CODES,
  ROLES,
  LOGIN_METHODS,
  USER_STATUS,
  ROLE_DEFAULT_LOGIN_METHOD,
  ROLE_MANAGEMENT_MATRIX,
  DEFAULT_ROLE_PERMISSIONS,
} = require('../config/constants');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { AuthAuditLog, AUDIT_EVENTS } = require('../models/AuthAuditLog');
const { generateCustomerId } = require('../utils/sequence');
const tokenService = require('./token.service');
const { ensureMobileEmailBinding } = require('./auth.service');

function canActorManageRole(actorRole, targetRole) {
  const allowed = ROLE_MANAGEMENT_MATRIX[actorRole] || [];
  return allowed.includes(targetRole);
}

function assertActorCanGrantPermissions(actor, requestedPermissions) {
  if (!requestedPermissions || requestedPermissions.length === 0) {
    return;
  }
  if (actor.role === ROLES.SUPER_ADMIN) {
    return;
  }
  const actorPerms = new Set(actor.permissions || []);
  for (const perm of requestedPermissions) {
    if (!actorPerms.has(perm)) {
      throw new AppError(
        `Cannot grant permission "${perm}" that you do not hold`,
        403,
        ERROR_CODES.FORBIDDEN
      );
    }
  }
}

function resolveLoginMethodForCreate(role, requestedMethod) {
  const defaultMethod = ROLE_DEFAULT_LOGIN_METHOD[role];
  if (!requestedMethod) {
    return defaultMethod;
  }
  if (role === ROLES.SALES) {
    return requestedMethod;
  }
  if (requestedMethod !== defaultMethod) {
    throw new AppError(
      `Role ${role} only supports ${defaultMethod} login method`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  return requestedMethod;
}

async function createUser({ actor, payload, ip, userAgent }) {
  const { name, role, mobile, email, loginId, password, loginMethod: reqMethod, permissions } =
    payload;

  if (!canActorManageRole(actor.role, role)) {
    throw new AppError(`You are not allowed to create a ${role} account`, 403, ERROR_CODES.FORBIDDEN);
  }

  const loginMethod = resolveLoginMethodForCreate(role, reqMethod);
  const resolvedPermissions = permissions
    ? [...new Set(permissions)]
    : [...(DEFAULT_ROLE_PERMISSIONS[role] || [])];

  assertActorCanGrantPermissions(actor, resolvedPermissions);

  await ensureMobileEmailBinding({ mobile, email });

  let finalLoginId = loginId ? loginId.trim().toLowerCase() : undefined;
  let customerId;
  let passwordHash;

  if (loginMethod === LOGIN_METHODS.PASSWORD) {
    if (!password) {
      throw new AppError(
        'Password is required for PASSWORD login method',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    if (role === ROLES.CUSTOMER) {
      customerId = await generateCustomerId();
      finalLoginId = customerId.toLowerCase();
    } else if (!finalLoginId) {
      throw new AppError(
        'loginId is required for PASSWORD login method',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  }

  if (finalLoginId) {
    const existingLogin = await User.findOne({ loginId: finalLoginId });
    if (existingLogin) {
      throw new AppError('Login ID already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
  }

  let user;
  try {
    user = await User.create({
      name,
      role,
      loginId: finalLoginId,
      customerId,
      mobile,
      email: email ? email.trim().toLowerCase() : undefined,
      passwordHash,
      loginMethod,
      permissions: resolvedPermissions,
      status: USER_STATUS.ACTIVE,
      createdBy: actor.id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        'User with this loginId, mobile, or email already exists',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }

  await AuthAuditLog.create({
    userId: user._id,
    actorId: actor.id,
    event: AUDIT_EVENTS.USER_CREATED,
    ip,
    userAgent,
    meta: { role, loginMethod },
  });

  return user;
}

async function listUsers({ actor, query }) {
  const { role, status, search, page, limit } = query;
  const filter = {};

  if (actor.role === ROLES.ADMIN) {
    const allowedRoles = ROLE_MANAGEMENT_MATRIX[ROLES.ADMIN];
    if (role) {
      filter.role = allowedRoles.includes(role) ? role : { $in: [] };
    } else {
      filter.role = { $in: allowedRoles };
    }
  } else if (role) {
    filter.role = role;
  }

  if (status) {
    filter.status = status;
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [
      { name: regex },
      { loginId: regex },
      { customerId: regex },
      { mobile: regex },
      { email: regex },
    ];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function findVisibleTargetUser({ actor, targetId }) {
  const user = await User.findById(targetId);
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (
    actor.role === ROLES.ADMIN &&
    (user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN)
  ) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return user;
}

async function updateUserStatus({ actor, targetId, status, ip, userAgent }) {
  const target = await findVisibleTargetUser({ actor, targetId });

  if (target._id.toString() === actor.id && status === USER_STATUS.INACTIVE) {
    throw new AppError('You cannot deactivate your own account', 403, ERROR_CODES.FORBIDDEN);
  }

  if (!canActorManageRole(actor.role, target.role)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  if (target.role === ROLES.SUPER_ADMIN && status === USER_STATUS.INACTIVE) {
    const activeSuperAdmins = await User.countDocuments({
      role: ROLES.SUPER_ADMIN,
      status: USER_STATUS.ACTIVE,
    });
    if (activeSuperAdmins <= 1) {
      throw new AppError(
        'Cannot deactivate the last active SUPER_ADMIN',
        403,
        ERROR_CODES.FORBIDDEN
      );
    }
  }

  const previousStatus = target.status;
  target.status = status;
  if (status === USER_STATUS.INACTIVE) {
    target.tokenVersion += 1;
  }
  await target.save();

  if (status === USER_STATUS.INACTIVE) {
    await tokenService.revokeAllUserSessions(target._id);
  }

  await AuthAuditLog.create({
    userId: target._id,
    actorId: actor.id,
    event: AUDIT_EVENTS.USER_STATUS_CHANGED,
    ip,
    userAgent,
    meta: { from: previousStatus, to: status },
  });

  return target;
}

async function updateUserPermissions({ actor, targetId, permissions, ip, userAgent }) {
  const target = await findVisibleTargetUser({ actor, targetId });

  if (target._id.toString() === actor.id) {
    throw new AppError('You cannot edit your own permissions', 403, ERROR_CODES.FORBIDDEN);
  }

  if (!canActorManageRole(actor.role, target.role)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const uniquePerms = [...new Set(permissions)];
  assertActorCanGrantPermissions(actor, uniquePerms);

  target.permissions = uniquePerms;
  await target.save();

  await AuthAuditLog.create({
    userId: target._id,
    actorId: actor.id,
    event: AUDIT_EVENTS.PERMISSIONS_CHANGED,
    ip,
    userAgent,
    meta: { permissions: uniquePerms },
  });

  return target;
}

async function updateUserLoginMethod({ actor, targetId, loginMethod }) {
  const target = await findVisibleTargetUser({ actor, targetId });

  if (!canActorManageRole(actor.role, target.role)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  if (target.role !== ROLES.SALES) {
    throw new AppError(
      'Login method can only be changed for SALES accounts',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  target.loginMethod = loginMethod;
  await target.save();

  return target;
}

async function adminResetPassword({ actor, targetId, temporaryPassword, ip, userAgent }) {
  const target = await findVisibleTargetUser({ actor, targetId });

  if (target.role === ROLES.SUPER_ADMIN) {
    throw new AppError(
      'SUPER_ADMIN password can only be reset via seed script',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (!canActorManageRole(actor.role, target.role)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  if (target.loginMethod !== LOGIN_METHODS.PASSWORD) {
    throw new AppError(
      'Password reset is only applicable to PASSWORD login accounts',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  target.passwordHash = await bcrypt.hash(temporaryPassword, env.BCRYPT_ROUNDS);
  target.mustChangePassword = true;
  target.failedLoginCount = 0;
  target.lockedUntil = null;
  target.tokenVersion += 1;
  await target.save();

  await tokenService.revokeAllUserSessions(target._id);

  await AuthAuditLog.create({
    userId: target._id,
    actorId: actor.id,
    event: AUDIT_EVENTS.PASSWORD_RESET,
    ip,
    userAgent,
    meta: { via: 'admin-reset' },
  });

  return target;
}

async function updateUserRole({ actor, targetId, role, permissions, ip, userAgent }) {
  if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only SUPER_ADMIN can change user roles', 403, ERROR_CODES.FORBIDDEN);
  }

  const target = await User.findById(targetId);
  if (!target) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (target._id.toString() === actor.id) {
    throw new AppError('You cannot change your own role', 403, ERROR_CODES.FORBIDDEN);
  }
  if (target.role === ROLES.SUPER_ADMIN) {
    throw new AppError('Cannot change role of a SUPER_ADMIN account', 403, ERROR_CODES.FORBIDDEN);
  }

  const previousRole = target.role;
  const nextPermissions = Array.isArray(permissions)
    ? [...new Set(permissions)]
    : [...(DEFAULT_ROLE_PERMISSIONS[role] || [])];
  const nextLoginMethod = ROLE_DEFAULT_LOGIN_METHOD[role] || target.loginMethod;

  await User.collection.updateOne(
    { _id: target._id },
    {
      $set: {
        role,
        permissions: nextPermissions,
        loginMethod: nextLoginMethod,
        updatedAt: new Date(),
      },
      $inc: { tokenVersion: 1 },
    }
  );

  await tokenService.revokeAllUserSessions(target._id);

  await AuthAuditLog.create({
    userId: target._id,
    actorId: actor.id,
    event: AUDIT_EVENTS.PERMISSIONS_CHANGED,
    ip,
    userAgent,
    meta: { action: 'ROLE_CHANGED', from: previousRole, to: role, permissions: nextPermissions },
  }).catch(() => {});

  return User.findById(target._id);
}

module.exports = {
  createUser,
  listUsers,
  getUserById: findVisibleTargetUser,
  updateUserStatus,
  updateUserPermissions,
  updateUserLoginMethod,
  updateUserRole,
  adminResetPassword,
};
