const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');

const ALLOWED_TRANSITIONS = Object.freeze({
  [COMPLAINT_STATUS.NEW]: [
    COMPLAINT_STATUS.UNDER_REVIEW,
    COMPLAINT_STATUS.ASSIGNED,
    COMPLAINT_STATUS.CANCELLED,
  ],
  [COMPLAINT_STATUS.UNDER_REVIEW]: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.CANCELLED],
  [COMPLAINT_STATUS.ASSIGNED]: [
    COMPLAINT_STATUS.UNDER_REVIEW,
    COMPLAINT_STATUS.IN_PROGRESS,
    COMPLAINT_STATUS.CANCELLED,
  ],
  [COMPLAINT_STATUS.IN_PROGRESS]: [COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CANCELLED],
  [COMPLAINT_STATUS.COMPLETED]: [COMPLAINT_STATUS.CLOSED],
  [COMPLAINT_STATUS.CLOSED]: [],
  [COMPLAINT_STATUS.CANCELLED]: [],
});

/**
 * Atomically transitions a complaint status matching the expected current status.
 */
async function transitionComplaintStatus({
  complaintId,
  fromStatus,
  toStatus,
  actorId,
  note = '',
  visibleToCustomer = true,
  extraSet = {},
  event = COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
}) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    throw new AppError(
      `Invalid status transition from ${fromStatus} to ${toStatus}`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  const updateSet = {
    status: toStatus,
    ...extraSet,
  };

  if (toStatus === COMPLAINT_STATUS.CANCELLED) {
    updateSet.cancelledAt = now;
    updateSet.cancelReason = note || null;
    updateSet['times.cancelledAt'] = now;
  }

  const updated = await Complaint.findOneAndUpdate(
    { _id: complaintId, status: fromStatus },
    { $set: updateSet },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'Complaint status changed concurrently',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event,
    actorId,
    fromStatus,
    toStatus,
    note,
    visibleToCustomer,
  });

  return updated;
}

module.exports = {
  ALLOWED_TRANSITIONS,
  transitionComplaintStatus,
};
