const mongoose = require('mongoose');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/text');
const User = require('../models/User');
const AssignmentOption = require('../models/AssignmentOption');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');

async function detectOverlaps({ complaintId, engineerIds, scheduledStart, durationMinutes }) {
  if (!scheduledStart) return [];
  const start = new Date(scheduledStart);
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

  const overlapping = await Complaint.find({
    _id: { $ne: complaintId },
    status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS] },
    'assignment.engineers.engineerId': { $in: engineerIds },
    'assignment.scheduledStart': { $ne: null, $lt: end },
  })
    .select('complaintNo assignment.scheduledStart assignment.durationMinutes assignment.engineers')
    .lean();

  const warnings = [];
  for (const doc of overlapping) {
    const docStart = new Date(doc.assignment.scheduledStart);
    const docEnd = new Date(docStart.getTime() + (doc.assignment.durationMinutes || 60) * 60 * 1000);
    if (docEnd > start && docStart < end) {
      warnings.push({
        complaintNo: doc.complaintNo,
        scheduledStart: docStart,
        durationMinutes: doc.assignment.durationMinutes || 60,
      });
    }
  }
  return warnings;
}

async function assignOrChangeComplaint({ actor, complaintId, payload }) {
  const {
    engineerIds,
    scheduledStart,
    durationMinutes = 60,
    optionId = null,
    instructions = '',
    reason = '',
    assignmentVersion,
  } = payload;

  const leadId = engineerIds.length === 1 ? engineerIds[0] : payload.leadId;

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (
    ![
      COMPLAINT_STATUS.NEW,
      COMPLAINT_STATUS.UNDER_REVIEW,
      COMPLAINT_STATUS.ASSIGNED,
      COMPLAINT_STATUS.IN_PROGRESS,
    ].includes(complaint.status)
  ) {
    throw new AppError(
      `Cannot assign a complaint in ${complaint.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  if ((complaint.assignmentVersion || 0) !== assignmentVersion) {
    throw new AppError(
      'Complaint assignment was modified by someone else. Refresh and retry.',
      409,
      ERROR_CODES.ASSIGNMENT_CONFLICT
    );
  }

  const isExistingAssigned = [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS].includes(
    complaint.status
  );
  if (isExistingAssigned && (!reason || reason.trim().length < 5)) {
    throw new AppError(
      'A reason (min 5 characters) is required when changing an existing assignment',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  if (scheduledStart) {
    const startDt = new Date(scheduledStart);
    if (startDt.getTime() < Date.now() - 60 * 1000 && !isExistingAssigned) {
      throw new AppError('scheduledStart cannot be in the past', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  // Validate engineers exist, are ACTIVE, and have role ENGINEER
  const users = await User.find({ _id: { $in: engineerIds } }).select('role status name');
  if (users.length !== engineerIds.length) {
    throw new AppError('One or more engineers not found', 409, ERROR_CODES.ENGINEER_NOT_AVAILABLE);
  }
  for (const u of users) {
    if (u.role !== ROLES.ENGINEER || u.status !== USER_STATUS.ACTIVE) {
      throw new AppError(
        `User ${u.name} is not an active ENGINEER`,
        409,
        ERROR_CODES.ENGINEER_NOT_AVAILABLE
      );
    }
  }

  if (optionId) {
    const opt = await AssignmentOption.findOne({ _id: optionId, isActive: true });
    if (!opt) {
      throw new AppError('Assignment option not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  const prevIds = (complaint.assignment?.engineers || []).map((e) => e.engineerId.toString());
  const nextIds = engineerIds.map(String);
  const added = nextIds.filter((id) => !prevIds.includes(id));
  const removed = prevIds.filter((id) => !nextIds.includes(id));
  const now = new Date();
  const nextStatus = isExistingAssigned ? complaint.status : COMPLAINT_STATUS.ASSIGNED;
  const action = isExistingAssigned
    ? added.length === 0 && removed.length === 0
      ? 'RESCHEDULED'
      : 'CHANGED'
    : 'ASSIGNED';

  const prevMap = new Map(
    (complaint.assignment?.engineers || []).map((e) => [e.engineerId.toString(), e])
  );
  const prevLeadEntry = (complaint.assignment?.engineers || []).find((e) => e.isLead);
  const prevLeadId = prevLeadEntry ? prevLeadEntry.engineerId.toString() : null;
  const leadChanged = Boolean(prevLeadId && leadId && prevLeadId !== leadId);
  const clearedAcceptedAt =
    leadChanged && complaint.times?.acceptedAt ? complaint.times.acceptedAt : null;

  const newEngineers = nextIds.map((id) => {
    const existing = prevMap.get(id);
    return {
      engineerId: id,
      isLead: id === leadId,
      assignedAt: existing?.assignedAt || now,
      assignedBy: existing?.assignedBy || actor.id,
      seenAt: existing?.seenAt || null, // preserve seenAt for engineers who stay
    };
  });

  const timeUpdates = {
    'times.lastAssignedAt': now,
  };
  if (!complaint.times?.firstAssignedAt) {
    timeUpdates['times.firstAssignedAt'] = now;
  }
  if (clearedAcceptedAt) {
    timeUpdates['times.acceptedAt'] = null;
  }

  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: complaint.status,
      assignmentVersion,
    },
    {
      $set: {
        status: nextStatus,
        'assignment.engineers': newEngineers,
        'assignment.scheduledStart': scheduledStart ? new Date(scheduledStart) : null,
        'assignment.durationMinutes': durationMinutes,
        'assignment.optionId': optionId || null,
        'assignment.instructions': instructions,
        ...timeUpdates,
      },
      $inc: { assignmentVersion: 1 },
      $push: {
        assignmentHistory: {
          action,
          added,
          removed,
          leadId,
          scheduledStart: scheduledStart ? new Date(scheduledStart) : null,
          reason: reason || (action === 'ASSIGNED' ? 'Initial assignment' : ''),
          by: actor.id,
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError(
      'Assignment conflict detected. Refresh and retry.',
      409,
      ERROR_CODES.ASSIGNMENT_CONFLICT
    );
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    fromStatus: complaint.status,
    toStatus: nextStatus,
    note: reason || `Complaint ${action.toLowerCase()}`,
    meta: clearedAcceptedAt ? { clearedAcceptedAt } : {},
    visibleToCustomer: true,
  });

  const overlapWarnings = await detectOverlaps({
    complaintId: updated._id,
    engineerIds: nextIds,
    scheduledStart,
    durationMinutes,
  });

  return { complaint: updated, overlapWarnings };
}

async function unassignComplaint({ actor, complaintId, reason, assignmentVersion }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (complaint.status !== COMPLAINT_STATUS.ASSIGNED) {
    throw new AppError(
      `Cannot unassign complaint in ${complaint.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }
  if ((complaint.assignmentVersion || 0) !== assignmentVersion) {
    throw new AppError('Assignment conflict detected', 409, ERROR_CODES.ASSIGNMENT_CONFLICT);
  }

  const removed = (complaint.assignment?.engineers || []).map((e) => e.engineerId);
  const now = new Date();

  const updated = await Complaint.findOneAndUpdate(
    { _id: complaint._id, status: COMPLAINT_STATUS.ASSIGNED, assignmentVersion },
    {
      $set: {
        status: COMPLAINT_STATUS.UNDER_REVIEW,
        'assignment.engineers': [],
        'assignment.scheduledStart': null,
      },
      $inc: { assignmentVersion: 1 },
      $push: {
        assignmentHistory: {
          action: 'UNASSIGNED',
          added: [],
          removed,
          leadId: null,
          scheduledStart: null,
          reason,
          by: actor.id,
          at: now,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Assignment conflict detected', 409, ERROR_CODES.ASSIGNMENT_CONFLICT);
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    fromStatus: COMPLAINT_STATUS.ASSIGNED,
    toStatus: COMPLAINT_STATUS.UNDER_REVIEW,
    note: reason,
    visibleToCustomer: true,
  });

  return updated;
}

async function listAssignments({ query }) {
  const {
    engineerId,
    complaintNo,
    priority,
    status,
    assignmentStatus,
    from,
    to,
    customer,
    page = 1,
    limit = 20,
  } = query;

  const match = {};
  if (status) match.status = status;
  if (priority) match.priority = priority;
  if (complaintNo) match.complaintNo = new RegExp(escapeRegex(complaintNo), 'i');
  if (engineerId) match['assignment.engineers.engineerId'] = new mongoose.Types.ObjectId(engineerId);
  if (assignmentStatus === 'UNASSIGNED') {
    match['assignment.engineers'] = { $size: 0 };
  } else if (assignmentStatus === 'ASSIGNED') {
    match['assignment.engineers.0'] = { $exists: true };
  }
  if (from || to) {
    match['assignment.scheduledStart'] = {};
    if (from) match['assignment.scheduledStart'].$gte = new Date(from);
    if (to) match['assignment.scheduledStart'].$lte = new Date(to);
  }

  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'customerId',
        foreignField: '_id',
        as: 'customerDoc',
      },
    },
    { $unwind: { path: '$customerDoc', preserveNullAndEmptyArrays: true } },
  ];

  if (customer) {
    const cRe = new RegExp(escapeRegex(customer), 'i');
    pipeline.push({
      $match: {
        $or: [{ 'customerDoc.name': cRe }, { 'customerDoc.mobile': cRe }],
      },
    });
  }

  const skip = (page - 1) * limit;
  const [result] = await Complaint.aggregate([
    ...pipeline,
    {
      $facet: {
        items: [{ $sort: { priorityRank: -1, createdAt: 1, _id: 1 } }, { $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const rows = result?.items || [];
  const total = result?.totalCount?.[0]?.count || 0;

  // Detect deactivated engineers for needsReassignment flag
  const allEngIds = rows.flatMap((r) => (r.assignment?.engineers || []).map((e) => e.engineerId));
  const engUsers = allEngIds.length
    ? await User.find({ _id: { $in: allEngIds } }).select('name status').lean()
    : [];
  const engMap = new Map(engUsers.map((u) => [u._id.toString(), u]));

  const assignments = rows.map((r) => {
    const engineers = (r.assignment?.engineers || []).map((e) => {
      const u = engMap.get(e.engineerId.toString());
      return {
        engineerId: e.engineerId.toString(),
        name: u?.name || '',
        status: u?.status || 'INACTIVE',
        isLead: Boolean(e.isLead),
      };
    });
    const needsReassignment =
      [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS].includes(r.status) &&
      engineers.some((e) => e.status !== USER_STATUS.ACTIVE);

    return {
      id: r._id.toString(),
      complaintNo: r.complaintNo,
      status: r.status,
      priority: r.priority,
      assignmentVersion: r.assignmentVersion || 0,
      scheduledStart: r.assignment?.scheduledStart || null,
      durationMinutes: r.assignment?.durationMinutes || 60,
      engineers,
      needsReassignment,
      customer: r.customerDoc
        ? { id: r.customerDoc._id.toString(), name: r.customerDoc.name, mobile: r.customerDoc.mobile }
        : null,
    };
  });

  return {
    assignments,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getAssignmentHistory(complaintId) {
  const complaint = await Complaint.findById(complaintId).select('complaintNo assignmentVersion assignmentHistory');
  if (!complaint) {
    throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return {
    complaintNo: complaint.complaintNo,
    assignmentVersion: complaint.assignmentVersion || 0,
    history: complaint.assignmentHistory || [],
  };
}

async function listReassignmentRequests({ status }) {
  const match = status ? { 'reassignmentRequests.status': status } : { 'reassignmentRequests.0': { $exists: true } };
  const docs = await Complaint.find(match).select('complaintNo status reassignmentRequests').lean();

  const requests = [];
  for (const doc of docs) {
    for (const r of doc.reassignmentRequests || []) {
      if (status && r.status !== status) continue;
      requests.push({
        id: r._id.toString(),
        complaintId: doc._id.toString(),
        complaintNo: doc.complaintNo,
        complaintStatus: doc.status,
        engineerId: r.engineerId.toString(),
        reason: r.reason,
        status: r.status,
        decidedBy: r.decidedBy ? r.decidedBy.toString() : null,
        decidedAt: r.decidedAt,
        decisionNote: r.decisionNote,
        createdAt: r.createdAt,
      });
    }
  }
  return requests;
}

async function decideReassignmentRequest({ actor, requestId, decision, note = '' }) {
  const complaint = await Complaint.findOne({ 'reassignmentRequests._id': requestId });
  if (!complaint) {
    throw new AppError('Reassignment request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const reqDoc = complaint.reassignmentRequests.id(requestId);
  if (reqDoc.status !== 'PENDING') {
    throw new AppError(
      'Reassignment request is already decided',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  reqDoc.status = decision;
  reqDoc.decidedBy = actor.id;
  reqDoc.decidedAt = new Date();
  reqDoc.decisionNote = note;
  await complaint.save();

  return {
    id: reqDoc._id.toString(),
    complaintId: complaint.id,
    status: reqDoc.status,
    decidedAt: reqDoc.decidedAt,
    decisionNote: reqDoc.decisionNote,
  };
}

module.exports = {
  assignOrChangeComplaint,
  unassignComplaint,
  listAssignments,
  getAssignmentHistory,
  listReassignmentRequests,
  decideReassignmentRequest,
};
