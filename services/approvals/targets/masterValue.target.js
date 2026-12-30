const { ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');
const { MasterValue } = require('../../../models/MasterValue');
const { getUsageCounts } = require('../../masterData/usage');

async function getSnapshot(targetId) {
  const d = await MasterValue.findById(targetId).select('type code name').lean();
  if (!d) return null;
  return { label: `${d.type}: ${d.name}`, reference: d.code };
}

async function canRequest(targetId) {
  const d = await MasterValue.findById(targetId).select('type isSystem').lean();
  if (!d) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
  if (d.isSystem) throw new AppError('System values cannot be deleted', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  return true;
}

async function execute(targetId) {
  const d = await MasterValue.findById(targetId).lean();
  if (!d) return { deleted: true, alreadyGone: true };
  if (d.isSystem) throw new AppError('System values cannot be deleted', 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  const usage = await getUsageCounts(d.type, targetId);
  if (usage.total > 0) {
    throw new AppError('Master value is now in use', 409, ERROR_CODES.MASTER_IN_USE);
  }
  await MasterValue.deleteOne({ _id: targetId });
  return { deleted: true };
}

module.exports = {
  type: 'MASTER_VALUE',
  allowedActions: ['DELETE'],
  getSnapshot,
  canRequest,
  execute,
};
