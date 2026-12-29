const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/money');
const { buildMapUrl } = require('../utils/geo');
const { safeDiffMs } = require('../utils/duration');
const User = require('../models/User');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');
const complaintStatusService = require('./complaintStatus.service');
const { computeTimeInfo } = require('./ticketTime.service');
const { evaluateClosurePolicy } = require('./closurePolicy.service');

function isEngineerAssigned(complaint, engineerId) {
  return (complaint.assignment?.engineers || []).some(
    (e) => e.engineerId && e.engineerId.toString() === engineerId
  );
}

function isLeadEngineer(complaint, engineerId) {
  return (complaint.assignment?.engineers || []).some(
    (e) => e.engineerId && e.engineerId.toString() === engineerId && e.isLead === true
  );
}

async function listEngineerJobs({ actor, query }) {
  const { status, date, page = 1, limit = 20 } = query;
  const filter = {
    'assignment.engineers.engineerId': actor.id,
  };
  if (status) filter.status = status;
  if (date) {
    const dt = new Date(`${date}T12:00:00+05:30`);
    const { startOfDay, endOfDay } = getIstDayBounds(dt);
    filter['assignment.scheduledStart'] = { $gte: startOfDay, $lte: endOfDay };
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Complaint.find(filter)
      .sort({ 'assignment.scheduledStart': 1, priorityRank: -1, createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .select('complaintNo title status priority location assignment createdAt')
      .lean(),
    Complaint.countDocuments(filter),
  ]);

  const now = new Date();
  return {
    jobs: docs.map((d) => ({
      id: d._id.toString(),
      complaintNo: d.complaintNo,
      title: d.title || '',
      status: d.status,
      priority: d.priority,
      scheduledStart: d.assignment?.scheduledStart || null,
      durationMinutes: d.assignment?.durationMinutes || 60,
      location: d.location
        ? {
            ...d.location,
            mapUrl: buildMapUrl(d.location.latitude, d.location.longitude),
          }
        : null,
      createdAt: d.createdAt,
      timeInfo: computeTimeInfo(d, now),
    })),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getEngineerJobDetail({ actor, complaintId }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const teamIds = (complaint.assignment?.engineers || []).map((e) => e.engineerId);
  const [customer, teamUsers, earlierComplaints] = await Promise.all([
    User.findById(complaint.customerId).select('name mobile').lean(),
    User.find({ _id: { $in: teamIds } }).select('name mobile').lean(),
    Complaint.find({
      customerId: complaint.customerId,
      _id: { $ne: complaint._id },
    })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('complaintNo title status createdAt')
      .lean(),
  ]);

  const teamMap = new Map(teamUsers.map((u) => [u._id.toString(), u]));
  const json = complaint.toJSON();

  return {
    id: json.id,
    complaintNo: json.complaintNo,
    title: json.title,
    description: json.description,
    status: json.status,
    priority: json.priority,
    scheduledStart: complaint.assignment?.scheduledStart || null,
    durationMinutes: complaint.assignment?.durationMinutes || 60,
    instructions: complaint.assignment?.instructions || '',
    team: (complaint.assignment?.engineers || []).map((e) => {
      const u = teamMap.get(e.engineerId.toString());
      return {
        id: e.engineerId.toString(),
        name: u?.name || '',
        mobile: u?.mobile || '',
        isLead: Boolean(e.isLead),
      };
    }),
    customer: customer
      ? {
          name: customer.name,
          mobile: customer.mobile,
          address: json.location?.addressText || '',
        }
      : null,
    location: json.location
      ? {
          ...json.location,
          mapUrl: buildMapUrl(json.location.latitude, json.location.longitude),
        }
      : null,
    attachments: json.attachments,
    service: {
      startedAt: complaint.service?.startedAt || null,
      completedAt: complaint.service?.completedAt || null,
      workSummary: complaint.service?.workSummary || '',
      actualMinutes: complaint.service?.actualMinutes || null,
      updates: (complaint.service?.updates || []).map((u) => ({
        id: u._id.toString(),
        note: u.note,
        by: u.by.toString(),
        at: u.at,
      })),
    },
    earlierComplaints: earlierComplaints.map((ec) => ({
      complaintNo: ec.complaintNo,
      title: ec.title || '',
      status: ec.status,
      date: ec.createdAt,
    })),
    timeInfo: computeTimeInfo(complaint),
    ...evaluateClosurePolicy(complaint, actor),
  };
}

async function acceptJob({ actor, complaintId }) {
  if (!env.ENABLE_ENGINEER_ACCEPT) {
    throw new AppError(
      'Engineer acceptance feature is disabled',
      403,
      ERROR_CODES.FEATURE_DISABLED
    );
  }

  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (complaint.status !== COMPLAINT_STATUS.ASSIGNED) {
    throw new AppError(
      `Cannot accept a job in ${complaint.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  if (complaint.times?.acceptedAt) {
    return {
      acceptedAt: complaint.times.acceptedAt,
      alreadyRecorded: true,
    };
  }

  const now = new Date();
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: COMPLAINT_STATUS.ASSIGNED,
      'assignment.engineers.engineerId': actor.id,
      'times.acceptedAt': null,
    },
    { $set: { 'times.acceptedAt': now } },
    { new: true }
  );

  if (!updated) {
    const fresh = await Complaint.findById(complaint._id).select('times.acceptedAt');
    return {
      acceptedAt: fresh?.times?.acceptedAt || now,
      alreadyRecorded: true,
    };
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    actorId: actor.id,
    note: 'Engineer accepted the job',
    meta: { milestone: 'ACCEPTED' },
    visibleToCustomer: false,
  });

  return {
    acceptedAt: updated.times.acceptedAt,
    alreadyRecorded: false,
  };
}

async function markVisited({ actor, complaintId }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (![COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS].includes(complaint.status)) {
    throw new AppError(
      `Cannot mark arrival for a job in ${complaint.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  if (complaint.times?.visitedAt) {
    return {
      visitedAt: complaint.times.visitedAt,
      alreadyRecorded: true,
    };
  }

  const now = new Date();
  const updated = await Complaint.findOneAndUpdate(
    {
      _id: complaint._id,
      status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS] },
      'assignment.engineers.engineerId': actor.id,
      'times.visitedAt': null,
    },
    { $set: { 'times.visitedAt': now } },
    { new: true }
  );

  if (!updated) {
    const fresh = await Complaint.findById(complaint._id).select('times.visitedAt');
    return {
      visitedAt: fresh?.times?.visitedAt || now,
      alreadyRecorded: true,
    };
  }

  await ComplaintActivity.create({
    complaintId: updated._id,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    actorId: actor.id,
    note: 'Engineer arrived on site',
    meta: { milestone: 'VISITED' },
    visibleToCustomer: true,
  });

  return {
    visitedAt: updated.times.visitedAt,
    alreadyRecorded: false,
  };
}

async function startJob({ actor, complaintId }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const now = new Date();
  return complaintStatusService.transitionComplaintStatus({
    complaintId: complaint._id,
    fromStatus: complaint.status,
    toStatus: COMPLAINT_STATUS.IN_PROGRESS,
    actorId: actor.id,
    note: 'Engineer started service',
    visibleToCustomer: true,
    extraSet: {
      'service.startedAt': now,
      'service.startedBy': actor.id,
      'times.startedAt': now,
    },
  });
}

async function addJobUpdate({ actor, complaintId, note }) {
  const complaint = await Complaint.findOneAndUpdate(
    {
      _id: complaintId,
      'assignment.engineers.engineerId': actor.id,
      status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS] },
    },
    {
      $push: {
        'service.updates': {
          note,
          by: actor.id,
          at: new Date(),
        },
      },
    },
    { new: true }
  );

  if (!complaint) {
    throw new AppError('Active assigned job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  await ComplaintActivity.create({
    complaintId: complaint._id,
    event: COMPLAINT_ACTIVITY_EVENTS.NOTE_ADDED,
    actorId: actor.id,
    note,
    visibleToCustomer: false,
  });

  return complaint.service.updates;
}

async function completeJob({ actor, complaintId, workSummary, actualMinutes }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (complaint.status !== COMPLAINT_STATUS.IN_PROGRESS) {
    throw new AppError(
      `Cannot complete a job in ${complaint.status} status`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  if (!isLeadEngineer(complaint, actor.id)) {
    throw new AppError('Only the lead engineer can complete this job', 403, ERROR_CODES.FORBIDDEN);
  }

  const now = new Date();
  const resolutionMs = safeDiffMs(now, complaint.createdAt, `resolution:${complaint.complaintNo}`);
  const extraSet = {
    'service.completedAt': now,
    'service.completedBy': actor.id,
    'service.workSummary': workSummary,
    'service.actualMinutes': actualMinutes,
    'times.resolvedAt': now,
  };
  if (complaint.times?.resolutionMs === null || complaint.times?.resolutionMs === undefined) {
    extraSet['times.resolutionMs'] = resolutionMs;
  }

  return complaintStatusService.transitionComplaintStatus({
    complaintId: complaint._id,
    fromStatus: COMPLAINT_STATUS.IN_PROGRESS,
    toStatus: COMPLAINT_STATUS.COMPLETED,
    actorId: actor.id,
    note: 'Service completed',
    visibleToCustomer: true,
    extraSet,
  });
}

async function requestReassignment({ actor, complaintId, reason }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint || !isEngineerAssigned(complaint, actor.id)) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const hasPending = (complaint.reassignmentRequests || []).some(
    (r) => r.engineerId.toString() === actor.id && r.status === 'PENDING'
  );
  if (hasPending) {
    throw new AppError(
      'You already have a pending reassignment request for this complaint',
      409,
      ERROR_CODES.DUPLICATE_RESOURCE
    );
  }

  complaint.reassignmentRequests.push({
    engineerId: actor.id,
    reason,
    status: 'PENDING',
    createdAt: new Date(),
  });
  await complaint.save();
  return complaint.reassignmentRequests[complaint.reassignmentRequests.length - 1];
}

module.exports = {
  listEngineerJobs,
  getEngineerJobDetail,
  acceptJob,
  markVisited,
  startJob,
  addJobUpdate,
  completeJob,
  requestReassignment,
};
