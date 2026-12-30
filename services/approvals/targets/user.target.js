const { ROLES, USER_STATUS, ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');
const User = require('../../../models/User');
const Session = require('../../../models/Session');
const { WidgetToken } = require('../../../models/WidgetToken');
const { DeviceToken } = require('../../../models/DeviceToken');

async function getSnapshot(targetId) {
  const u = await User.findById(targetId).select('name mobile role status').lean();
  if (!u) return null;
  return { label: `${u.name} (${u.role})`, reference: u.mobile };
}

async function canRequest(targetId, actorId) {
  const u = await User.findById(targetId).select('role status').lean();
  if (!u) throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  if (u.role === ROLES.SUPER_ADMIN) {
    throw new AppError('Super Admin accounts cannot be deactivated via approval request', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }
  if (u.role === ROLES.CUSTOMER) {
    throw new AppError('Use targetType CUSTOMER for customer accounts', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }
  if (String(targetId) === String(actorId)) {
    throw new AppError('You cannot request removal of your own account', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }
  return true;
}

async function execute(targetId, action, approverId) {
  const u = await User.findById(targetId);
  if (!u) throw new AppError('User no longer exists', 404, ERROR_CODES.NOT_FOUND);
  if (u.role === ROLES.SUPER_ADMIN) {
    throw new AppError('Cannot remove a Super Admin account', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }
  if (String(targetId) === String(approverId)) {
    throw new AppError('Cannot approve removal of your own account', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }

  // Idempotent deactivation: revoke all sessions, widget tokens, and device tokens
  u.status = USER_STATUS.INACTIVE;
  u.tokenVersion = (u.tokenVersion || 0) + 1;
  await u.save();

  await Promise.all([
    Session.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    WidgetToken.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    DeviceToken.deleteMany({ userId: u._id }),
  ]);

  return { action, status: 'INACTIVE', userId: String(u._id) };
}

module.exports = {
  type: 'USER',
  allowedActions: ['DEACTIVATE', 'ARCHIVE'],
  getSnapshot,
  canRequest,
  execute,
};
