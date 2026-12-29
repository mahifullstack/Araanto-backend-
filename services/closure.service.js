const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { DAY_MS } = require('../utils/duration');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');
const User = require('../models/User');
const { evaluateClosurePolicy } = require('./closurePolicy.service');
const { computeTimeInfo } = require('./ticketTime.service');

async function closeByCustomer({ actor, complaintId, remarks = '' }) {
  const complaint = await Complaint.findOne({ _id: complaintId, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const policy = evaluateClosurePolicy(complaint, actor);
  if (!policy.canClose) {
    if (policy.closeBlockedReason === 'CUSTOMER_CLOSE_DISABLED') {
      throw new AppError('Customer closure is currently disabled', 403, ERROR_CODES.FEATURE_DISABLED);
    }
    if (
      policy.closeBlockedReason === 'ADMIN_CLOSURE_REQUIRED' ||
      policy.closeBlockedReason === 'ASSET_REQUIRES_ADMIN_CLOSURE'
    ) {
      throw new AppError(
        'This ticket requires Admin closure',
        403,
        ERROR_CODES.ADMIN_CLOSURE_REQUIRED
      );
    }
    throw new AppError(
      policy.closeBlockedReason || 'Ticket cannot be closed',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  // Atomic conditional update includes adminClosureRequired & assetId so a concurrent flag change cannot be bypassed
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      customerId: actor.id,
      status: COMPLAINT_STATUS.COMPLETED,
      adminClosureRequired: { $ne: true },
      assetId: null,
    },
    {
      $set: {
        status: COMPLAINT_STATUS.CLOSED,
        'times.closedAt': now,
        closure: {
          closedBy: actor.id,
          closedByRole: actor.role,
          closedAt: now,
          remarks,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    const fresh = await Complaint.findById(complaint._id).lean();
    if (fresh && (fresh.adminClosureRequired || fresh.assetId)) {
      throw new AppError(
        'This ticket requires Admin closure',
        403,
        ERROR_CODES.ADMIN_CLOSURE_REQUIRED
      );
    }
    throw new AppError(
      'Ticket status changed concurrently and could not be closed',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    fromStatus: COMPLAINT_STATUS.COMPLETED,
    toStatus: COMPLAINT_STATUS.CLOSED,
    note: remarks || 'Ticket closed by customer',
    visibleToCustomer: true,
  });

  return {
    ...updated.toJSON(),
    timeInfo: computeTimeInfo(updated, now),
    ...evaluateClosurePolicy(updated, actor),
  };
}

async function closeByAdmin({ actor, complaintId, remarks }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (complaint.status !== COMPLAINT_STATUS.COMPLETED) {
    throw new AppError(
      `Only COMPLETED tickets can be closed (current: ${complaint.status})`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: COMPLAINT_STATUS.COMPLETED,
    },
    {
      $set: {
        status: COMPLAINT_STATUS.CLOSED,
        'times.closedAt': now,
        closure: {
          closedBy: actor.id,
          closedByRole: actor.role,
          closedAt: now,
          remarks,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'Ticket status changed concurrently and could not be closed',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    fromStatus: COMPLAINT_STATUS.COMPLETED,
    toStatus: COMPLAINT_STATUS.CLOSED,
    note: remarks,
    visibleToCustomer: true,
  });

  return {
    ...updated.toJSON(),
    timeInfo: computeTimeInfo(updated, now),
    ...evaluateClosurePolicy(updated, actor),
  };
}

async function updateClosureControl({ actor, complaintId, adminClosureRequired }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (complaint.status === COMPLAINT_STATUS.CLOSED) {
    throw new AppError(
      'Closure control flag cannot be changed after ticket is CLOSED',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const previous = Boolean(complaint.adminClosureRequired);
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: { $ne: COMPLAINT_STATUS.CLOSED },
    },
    {
      $set: { adminClosureRequired },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'Ticket was closed concurrently',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    actorId: actor.id,
    note: `adminClosureRequired changed from ${previous} to ${adminClosureRequired}`,
    meta: { adminClosureRequired: { from: previous, to: adminClosureRequired } },
    visibleToCustomer: false,
  });

  return {
    id: updated.id,
    complaintNo: updated.complaintNo,
    adminClosureRequired: updated.adminClosureRequired,
    status: updated.status,
  };
}

async function reopenTicket({ actor, complaintId, reason, isCustomer = false }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (isCustomer) {
    if (complaint.customerId.toString() !== actor.id) {
      throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
    }
    if (!env.CUSTOMER_REOPEN_ENABLED) {
      throw new AppError('Customer reopen is currently disabled', 403, ERROR_CODES.FEATURE_DISABLED);
    }
  }

  if (![COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CLOSED].includes(complaint.status)) {
    throw new AppError(
      `Only COMPLETED or CLOSED tickets can be reopened (current: ${complaint.status})`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const now = new Date();
  if (isCustomer) {
    const resolvedAt = complaint.times?.resolvedAt || complaint.service?.completedAt || null;
    if (!resolvedAt) {
      throw new AppError('Reopen window expired', 409, ERROR_CODES.REOPEN_WINDOW_EXPIRED);
    }
    const maxAllowedMs = env.REOPEN_WINDOW_DAYS * DAY_MS;
    if (now.getTime() - new Date(resolvedAt).getTime() > maxAllowedMs) {
      throw new AppError(
        `Ticket can only be reopened within ${env.REOPEN_WINDOW_DAYS} days of resolution`,
        409,
        ERROR_CODES.REOPEN_WINDOW_EXPIRED
      );
    }
  }

  // Target status: ASSIGNED if at least one assigned engineer is ACTIVE, else UNDER_REVIEW
  const engIds = (complaint.assignment?.engineers || []).map((e) => e.engineerId);
  let activeEngCount = 0;
  if (engIds.length > 0) {
    activeEngCount = await User.countDocuments({
      _id: { $in: engIds },
      role: ROLES.ENGINEER,
      status: USER_STATUS.ACTIVE,
    });
  }
  const targetStatus =
    activeEngCount > 0 ? COMPLAINT_STATUS.ASSIGNED : COMPLAINT_STATUS.UNDER_REVIEW;

  const historyEntry = {
    cycle: complaint.cycle || 1,
    closedBy: complaint.closure?.closedBy || null,
    closedByRole: complaint.closure?.closedByRole || null,
    closedAt: complaint.closure?.closedAt || null,
    remarks: complaint.closure?.remarks || '',
    resolvedAt: complaint.times?.resolvedAt || complaint.service?.completedAt || null,
    resolutionMs: complaint.times?.resolutionMs ?? null,
    completedBy: complaint.service?.completedBy || null,
    workSummary: complaint.service?.workSummary || '',
    reopenedBy: actor.id,
    reopenedAt: now,
    reopenReason: reason,
  };

  const fromStatus = complaint.status;
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: fromStatus,
      cycle: complaint.cycle || 1,
    },
    {
      $set: {
        status: targetStatus,
        closure: {
          closedBy: null,
          closedByRole: null,
          closedAt: null,
          remarks: '',
        },
        'times.resolvedAt': null,
        'times.resolutionMs': null,
        'times.closedAt': null,
        'times.startedAt': null,
        'times.visitedAt': null,
        'times.acceptedAt': null,
        'service.startedAt': null,
        'service.startedBy': null,
        'service.completedAt': null,
        'service.completedBy': null,
        'service.workSummary': '',
        'service.actualMinutes': null,
      },
      $inc: { cycle: 1 },
      $push: { closureHistory: historyEntry },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'Ticket was modified concurrently and could not be reopened',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    fromStatus,
    toStatus: targetStatus,
    note: reason,
    meta: { milestone: 'REOPENED', newCycle: updated.cycle },
    visibleToCustomer: true,
  });

  return {
    ...updated.toJSON(),
    timeInfo: computeTimeInfo(updated, now),
    ...evaluateClosurePolicy(updated, actor),
  };
}

async function listPendingClosure({ query }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;
  const filter = { status: COMPLAINT_STATUS.COMPLETED };

  const [docs, total] = await Promise.all([
    Complaint.find(filter).sort({ 'times.resolvedAt': 1, updatedAt: 1 }).skip(skip).limit(limit).lean(),
    Complaint.countDocuments(filter),
  ]);

  const now = new Date();
  const tickets = docs.map((d) => ({
    id: d._id.toString(),
    complaintNo: d.complaintNo,
    title: d.title || '',
    status: d.status,
    cycle: d.cycle || 1,
    adminClosureRequired: Boolean(d.adminClosureRequired),
    assetId: d.assetId ? d.assetId.toString() : null,
    resolvedAt: d.times?.resolvedAt || d.service?.completedAt || null,
    timeInfo: computeTimeInfo(d, now),
  }));

  return {
    tickets,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getClosureHistory({ complaintId }) {
  const complaint = await Complaint.findById(complaintId)
    .select('complaintNo status cycle closure closureHistory adminClosureRequired assetId')
    .lean();
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return {
    complaintId: complaint._id.toString(),
    complaintNo: complaint.complaintNo,
    status: complaint.status,
    cycle: complaint.cycle || 1,
    adminClosureRequired: Boolean(complaint.adminClosureRequired),
    currentClosure: complaint.closure || null,
    closureHistory: complaint.closureHistory || [],
  };
}

module.exports = {
  closeByCustomer,
  closeByAdmin,
  updateClosureControl,
  reopenTicket,
  listPendingClosure,
  getClosureHistory,
};
