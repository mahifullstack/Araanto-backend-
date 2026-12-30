const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { AttendanceSession } = require('../models/AttendanceSession');

async function listPending(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {
    $or: [
      { 'clockInApproval.status': 'PENDING' },
      { 'clockOutApproval.status': 'PENDING' },
    ],
  };
  if (query.userId) filter.userId = query.userId;
  if (query.date) filter.workDate = query.date;

  const [items, total] = await Promise.all([
    AttendanceSession.find(filter)
      .populate('userId', 'name mobile email role')
      .sort({ workDate: -1, clockInAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AttendanceSession.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function decide({ sessionId, punch, decision, remarks = '', actorId }) {
  const session = await AttendanceSession.findById(sessionId);
  if (!session) {
    throw new AppError('Attendance session not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (String(session.userId) === String(actorId)) {
    throw new AppError(
      'You cannot approve or reject your own attendance',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }

  if (punch === 'OUT' && !session.clockOutAt) {
    throw new AppError('Cannot decide clock-out before employee clocks out', 409, ERROR_CODES.NOT_CLOCKED_IN);
  }

  const field = punch === 'IN' ? 'clockInApproval' : 'clockOutApproval';
  const now = new Date();

  const updated = await AttendanceSession.findOneAndUpdate(
    { _id: sessionId, [`${field}.status`]: 'PENDING' },
    {
      $set: {
        [`${field}.status`]: decision,
        [`${field}.decidedBy`]: actorId,
        [`${field}.decidedAt`]: now,
        [`${field}.remarks`]: remarks,
      },
      $push: {
        audit: {
          action: `${punch}_APPROVAL_${decision}`,
          by: actorId,
          at: now,
          before: { [field]: { status: 'PENDING' } },
          after: { [field]: { status: decision, remarks } },
          note: remarks,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      `Clock-${punch.toLowerCase()} approval has already been decided or is not required`,
      409,
      ERROR_CODES.ALREADY_DECIDED
    );
  }

  return updated;
}

module.exports = {
  listPending,
  decide,
};
