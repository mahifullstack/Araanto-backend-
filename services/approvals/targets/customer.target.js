const { ROLES, USER_STATUS, ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');
const User = require('../../../models/User');
const Session = require('../../../models/Session');
const { DeviceToken } = require('../../../models/DeviceToken');

async function getSnapshot(targetId) {
  const u = await User.findOne({ _id: targetId, role: ROLES.CUSTOMER })
    .select('name mobile customerId')
    .lean();
  if (!u) return null;
  return { label: u.name, reference: u.customerId || u.mobile };
}

async function canRequest(targetId) {
  const u = await User.findOne({ _id: targetId, role: ROLES.CUSTOMER }).select('_id').lean();
  if (!u) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  return true;
}

async function execute(targetId, action) {
  const u = await User.findOne({ _id: targetId, role: ROLES.CUSTOMER });
  if (!u) throw new AppError('Customer no longer exists', 404, ERROR_CODES.NOT_FOUND);
  u.status = USER_STATUS.INACTIVE;
  u.tokenVersion = (u.tokenVersion || 0) + 1;
  await u.save();

  await Promise.all([
    Session.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    DeviceToken.deleteMany({ userId: u._id }),
  ]);

  return { action, status: 'INACTIVE', customerId: String(u._id) };
}

module.exports = {
  type: 'CUSTOMER',
  allowedActions: ['DEACTIVATE', 'ARCHIVE'],
  getSnapshot,
  canRequest,
  execute,
};
