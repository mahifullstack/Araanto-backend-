const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { safeDiffMs } = require('../utils/duration');
const { Complaint } = require('../models/Complaint');
const { ComplaintActivity, COMPLAINT_ACTIVITY_EVENTS } = require('../models/ComplaintActivity');
const User = require('../models/User');

const CUSTOMER_ALLOWED_TYPES = new Set([
  'CREATED',
  'ASSIGNED',
  'VISITED',
  'STARTED',
  'COMPLETED',
  'CANCELLED',
  'CLOSED',
  'REOPENED',
]);

function mapActivityToType(act) {
  if (act.event === COMPLAINT_ACTIVITY_EVENTS.CREATED) return 'CREATED';
  if (act.event === COMPLAINT_ACTIVITY_EVENTS.CANCELLED) return 'CANCELLED';
  if (act.meta?.milestone === 'ACCEPTED') return 'ACCEPTED';
  if (act.meta?.milestone === 'VISITED') return 'VISITED';
  if (act.meta?.milestone === 'REOPENED') return 'REOPENED';
  if (act.event === COMPLAINT_ACTIVITY_EVENTS.STATUS_CHANGED) {
    if (act.toStatus === 'ASSIGNED') return 'ASSIGNED';
    if (act.toStatus === 'IN_PROGRESS') return 'STARTED';
    if (act.toStatus === 'COMPLETED') return 'COMPLETED';
    if (act.toStatus === 'CLOSED') return 'CLOSED';
    if (act.toStatus === 'CANCELLED') return 'CANCELLED';
    if (act.toStatus === 'UNDER_REVIEW') return 'UNDER_REVIEW';
    return 'STATUS_CHANGED';
  }
  return act.event;
}

function defaultLabel(type, toStatus) {
  const labels = {
    CREATED: 'Ticket created',
    UNDER_REVIEW: 'Under review',
    ASSIGNED: 'Engineer assigned',
    ACCEPTED: 'Engineer accepted',
    VISITED: 'Engineer arrived on site',
    STARTED: 'Service started',
    COMPLETED: 'Service completed',
    CLOSED: 'Ticket closed',
    REOPENED: 'Ticket reopened',
    CANCELLED: 'Ticket cancelled',
    PRIORITY_CHANGED: 'Priority changed',
    NOTE_ADDED: 'Note added',
    ATTACHMENT_ADDED: 'Attachment added',
    LOCATION_CHANGED: 'Location changed',
    STATUS_CHANGED: toStatus ? `Status changed to ${toStatus}` : 'Status changed',
  };
  return labels[type] || type;
}

/**
 * Builds a chronologically ordered, deduplicated ticket timeline from
 * ComplaintActivity and Complaint milestone timestamps.
 *
 * audience: 'ADMIN' | 'ENGINEER' | 'CUSTOMER'
 */
async function getTicketTimeline({ complaintId, actor, audience = 'ADMIN' }) {
  const complaint = await Complaint.findById(complaintId).lean();
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (audience === 'CUSTOMER' && complaint.customerId.toString() !== actor.id) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (audience === 'ENGINEER') {
    const isAssigned = (complaint.assignment?.engineers || []).some(
      (e) => e.engineerId.toString() === actor.id
    );
    if (!isAssigned) {
      throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  const activityQuery = { complaintId: complaint._id };
  if (audience === 'CUSTOMER') {
    activityQuery.visibleToCustomer = true;
  }

  const activities = await ComplaintActivity.find(activityQuery).sort({ createdAt: 1 }).lean();
  const actorIds = [...new Set(activities.map((a) => a.actorId?.toString()).filter(Boolean))];
  const actors = actorIds.length
    ? await User.find({ _id: { $in: actorIds } }).select('name role').lean()
    : [];
  const actorMap = new Map(actors.map((u) => [u._id.toString(), u]));

  const currentEngineerIds = new Set(
    (complaint.assignment?.engineers || []).map((e) => e.engineerId.toString())
  );

  const entries = [];
  const seenMilestoneTypes = new Set();

  for (const act of activities) {
    const type = mapActivityToType(act);
    if (audience === 'CUSTOMER' && !CUSTOMER_ALLOWED_TYPES.has(type)) {
      continue;
    }

    const u = act.actorId ? actorMap.get(act.actorId.toString()) : null;
    let actorName = u?.name || null;
    let actorRole = u?.role || null;
    let note = act.note || '';

    // For customer view, never expose internal notes, priority, reassignment reasons, or removed engineer names
    if (audience === 'CUSTOMER') {
      if (u?.role === 'ENGINEER' && !currentEngineerIds.has(u._id.toString())) {
        actorName = null;
      }
      if (type === 'ASSIGNED') {
        note = '';
      }
    }

    entries.push({
      type,
      label: defaultLabel(type, act.toStatus),
      at: new Date(act.createdAt),
      actorName,
      actorRole,
      fromStatus: act.fromStatus || null,
      toStatus: act.toStatus || null,
      note,
    });
    seenMilestoneTypes.add(type);
  }

  // Synthesize missing milestones so timeline is complete even if an activity row is absent
  const times = complaint.times || {};
  const service = complaint.service || {};
  const milestones = [
    { type: 'CREATED', at: complaint.createdAt },
    { type: 'ASSIGNED', at: times.firstAssignedAt },
    { type: 'ACCEPTED', at: times.acceptedAt },
    { type: 'VISITED', at: times.visitedAt },
    { type: 'STARTED', at: times.startedAt || service.startedAt },
    { type: 'COMPLETED', at: times.resolvedAt || service.completedAt },
    { type: 'CLOSED', at: times.closedAt },
    { type: 'CANCELLED', at: times.cancelledAt || complaint.cancelledAt },
  ];

  for (const m of milestones) {
    if (!m.at) continue;
    if (audience === 'CUSTOMER' && !CUSTOMER_ALLOWED_TYPES.has(m.type)) continue;
    if (seenMilestoneTypes.has(m.type)) continue;

    entries.push({
      type: m.type,
      label: defaultLabel(m.type, null),
      at: new Date(m.at),
      actorName: null,
      actorRole: null,
      fromStatus: null,
      toStatus: null,
      note: '',
    });
  }

  // Sort oldest first
  entries.sort((a, b) => a.at.getTime() - b.at.getTime());

  // Compute elapsed times
  const createdAt = complaint.createdAt ? new Date(complaint.createdAt) : null;
  let prevAt = null;
  const timeline = entries.map((entry) => {
    const elapsedSinceCreatedMs = safeDiffMs(entry.at, createdAt, 'timeline:created');
    const elapsedSincePreviousMs = prevAt ? safeDiffMs(entry.at, prevAt, 'timeline:prev') : 0;
    prevAt = entry.at;
    return {
      ...entry,
      elapsedSinceCreatedMs,
      elapsedSincePreviousMs,
    };
  });

  return {
    complaintId: complaint._id.toString(),
    complaintNo: complaint.complaintNo,
    timeline,
  };
}

module.exports = {
  getTicketTimeline,
};
