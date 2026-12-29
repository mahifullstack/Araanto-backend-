const { env } = require('../config/env');
const { getIstDayBounds } = require('../utils/dates');
const { COMPLAINT_STATUS, COMPLAINT_PRIORITY } = require('../models/Complaint');

const CLOSED_STATUSES = Object.freeze([
  COMPLAINT_STATUS.COMPLETED,
  COMPLAINT_STATUS.CLOSED,
  COMPLAINT_STATUS.CANCELLED,
]);

const ENGINEER_OPEN_STATUSES = Object.freeze([
  COMPLAINT_STATUS.ASSIGNED,
  COMPLAINT_STATUS.IN_PROGRESS,
]);

const PRIORITY_STARS = Object.freeze({
  [COMPLAINT_PRIORITY.NORMAL]: 3,
  [COMPLAINT_PRIORITY.HIGH]: 4,
  [COMPLAINT_PRIORITY.URGENT]: 5,
});

function buildEngineerBucketCondition(bucket, engineerId, now = new Date()) {
  const { startOfDay, endOfDay } = getIstDayBounds(now);

  if (bucket === 'new') {
    return {
      'assignment.engineers': {
        $elemMatch: {
          engineerId,
          seenAt: null,
        },
      },
    };
  }

  if (bucket === 'today') {
    return {
      $or: [
        { 'assignment.scheduledStart': { $lte: endOfDay } },
        { status: COMPLAINT_STATUS.IN_PROGRESS },
        { 'assignment.scheduledStart': null },
      ],
    };
  }

  if (bucket === 'upcoming') {
    return {
      status: { $ne: COMPLAINT_STATUS.IN_PROGRESS },
      'assignment.scheduledStart': { $gt: endOfDay },
    };
  }

  if (bucket === 'overdue') {
    return {
      'assignment.scheduledStart': { $ne: null, $lt: startOfDay },
    };
  }

  return {};
}

function buildAdminBucketCondition(bucket, now = new Date()) {
  const { startOfDay, endOfDay } = getIstDayBounds(now);
  const newSince = new Date(now.getTime() - env.NEW_TASK_HOURS * 60 * 60 * 1000);

  if (bucket === 'new') {
    return {
      $or: [
        {
          status: { $in: [COMPLAINT_STATUS.NEW, COMPLAINT_STATUS.UNDER_REVIEW] },
          'assignment.engineers': { $size: 0 },
        },
        {
          'assignment.engineers.assignedAt': { $gte: newSince },
        },
      ],
    };
  }

  if (bucket === 'today') {
    return {
      'assignment.engineers.0': { $exists: true },
      $or: [
        { 'assignment.scheduledStart': { $lte: endOfDay } },
        { status: COMPLAINT_STATUS.IN_PROGRESS },
        { 'assignment.scheduledStart': null },
      ],
    };
  }

  if (bucket === 'upcoming') {
    return {
      'assignment.engineers.0': { $exists: true },
      status: { $ne: COMPLAINT_STATUS.IN_PROGRESS },
      'assignment.scheduledStart': { $gt: endOfDay },
    };
  }

  if (bucket === 'overdue') {
    return {
      'assignment.scheduledStart': { $ne: null, $lt: startOfDay },
    };
  }

  return {};
}

function computeIsOverdue(doc, now = new Date()) {
  if (CLOSED_STATUSES.includes(doc.status)) return false;
  if (!doc.assignment?.scheduledStart) return false;
  const { startOfDay } = getIstDayBounds(now);
  return new Date(doc.assignment.scheduledStart).getTime() < startOfDay.getTime();
}

function computeStars(priority) {
  return PRIORITY_STARS[priority] || 3;
}

module.exports = {
  CLOSED_STATUSES,
  ENGINEER_OPEN_STATUSES,
  PRIORITY_STARS,
  buildEngineerBucketCondition,
  buildAdminBucketCondition,
  computeIsOverdue,
  computeStars,
};
