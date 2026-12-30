const crypto = require('crypto');
const mongoose = require('mongoose');
const { env } = require('../config/env');
const { ROLES } = require('../config/constants');
const { getIstDateKey } = require('../utils/dates');
const { AttendanceSession } = require('../models/AttendanceSession');
const { RegularisationRequest } = require('../models/RegularisationRequest');
const { expireStaleOpenSession } = require('./attendance.service');
const { computeSessionMinutes } = require('./workingHours.service');
const {
  ENGINEER_OPEN_STATUSES,
  buildEngineerBucketCondition,
  computeIsOverdue,
} = require('./taskBucket.service');

let Notification = null;
let Complaint = null;
let Reminder = null;

try { Notification = require('../models/Notification'); } catch {}
try { ({ Complaint } = require('../models/Complaint')); } catch {}
try { ({ Reminder } = require('../models/Reminder')); } catch {}

/**
 * Computes the lightweight attendance widget payload (Module 4.25).
 * Reused internally by Module 4.33 getWidgetSummary().
 */
async function getAttendanceWidget(userId, now = new Date()) {
  const openSession = await expireStaleOpenSession(userId, now);
  const workDate = getIstDateKey(now);

  const [todaySessions, pendingApprovals, pendingRegularisations, unreadNotifications] =
    await Promise.all([
      AttendanceSession.find({ userId, workDate }).sort({ clockInAt: 1 }).lean(),
      AttendanceSession.countDocuments({
        userId,
        $or: [
          { 'clockInApproval.status': 'PENDING' },
          { 'clockOutApproval.status': 'PENDING' },
        ],
      }),
      RegularisationRequest.countDocuments({ userId, status: 'PENDING' }),
      Notification ? Notification.countDocuments({ userId, readAt: null }) : Promise.resolve(null),
    ]);

  let todayWorkedMinutes = 0;
  for (const s of todaySessions) {
    if (s.state === 'OPEN') {
      todayWorkedMinutes += computeSessionMinutes(s.clockInAt, now) || 0;
    } else if (s.workedMinutes != null) {
      todayWorkedMinutes += s.workedMinutes;
    } else if (s.clockOutAt) {
      todayWorkedMinutes += computeSessionMinutes(s.clockInAt, s.clockOutAt) || 0;
    }
  }

  if (openSession && openSession.workDate !== workDate) {
    todayWorkedMinutes += computeSessionMinutes(openSession.clockInAt, now) || 0;
  }

  let status = 'NOT_CLOCKED_IN';
  let currentSession = null;
  if (openSession) {
    status = 'CLOCKED_IN';
    currentSession = {
      id: String(openSession._id),
      clockInAt: openSession.clockInAt,
      workDate: openSession.workDate,
      approvalStatus: openSession.clockInApproval?.status || 'NOT_REQUIRED',
      runningMinutes: computeSessionMinutes(openSession.clockInAt, now) || 0,
    };
  } else if (todaySessions.length > 0) {
    status = 'CLOCKED_OUT';
  }

  const payload = {
    serverTimeUtc: now.toISOString(),
    timezone: env.APP_TIMEZONE,
    workDate,
    status,
    currentSession,
    todayWorkedMinutes,
    canClockIn: !openSession,
    canClockOut: Boolean(openSession),
    blockedReason: null,
    pendingApprovals,
    pendingRegularisations,
    unreadNotifications,
    refreshAfterSeconds: env.WIDGET_REFRESH_SECONDS,
  };

  const etagSource = JSON.stringify({
    workDate,
    status,
    sessionId: currentSession?.id || null,
    todayWorkedMinutes,
    pendingApprovals,
    pendingRegularisations,
    unreadNotifications,
  });
  const etag = `W/"${crypto.createHash('sha1').update(etagSource).digest('hex')}"`;

  return { payload, etag };
}

async function getEngineerTaskCounts(engineerId, now = new Date()) {
  if (!Complaint) return null;
  const engObjId = new mongoose.Types.ObjectId(String(engineerId));
  const base = {
    'assignment.engineers.engineerId': engObjId,
    status: { $in: ENGINEER_OPEN_STATUSES },
  };
  const [newCount, todayCount, upcomingCount, overdueCount, pendingCount] = await Promise.all([
    Complaint.countDocuments({ $and: [base, buildEngineerBucketCondition('new', engObjId, now)] }),
    Complaint.countDocuments({ $and: [base, buildEngineerBucketCondition('today', engObjId, now)] }),
    Complaint.countDocuments({ $and: [base, buildEngineerBucketCondition('upcoming', engObjId, now)] }),
    Complaint.countDocuments({ ...base, 'assignment.scheduledStart': { $lt: now } }),
    Complaint.countDocuments(base),
  ]);
  return {
    new: newCount,
    today: todayCount,
    upcoming: upcomingCount,
    overdue: overdueCount,
    pending: pendingCount,
  };
}

/**
 * Combined read-only widget summary (Module 4.33).
 * Never marks any task as seen or notification as read.
 * No coordinates, salary, customer mobile, or address returned.
 */
async function getWidgetSummary({ userId, role }, now = new Date()) {
  const { payload: att } = await getAttendanceWidget(userId, now);

  const tasks = role === ROLES.ENGINEER ? await getEngineerTaskCounts(userId, now) : null;

  let reminders = [];
  if (Reminder) {
    const rDocs = await Reminder.find({
      recipientIds: userId,
      status: 'ACTIVE',
      nextRunAt: { $ne: null },
    })
      .select('title nextRunAt')
      .sort({ nextRunAt: 1 })
      .limit(env.WIDGET_REMINDER_LIMIT)
      .lean();
    reminders = rDocs.map((r) => ({
      id: String(r._id),
      title: r.title,
      dueAt: r.nextRunAt,
      taskId: null,
    }));
  }

  const summary = {
    serverTimeUtc: now.toISOString(),
    workDate: att.workDate,
    attendance: {
      status: att.status,
      clockInAt: att.currentSession?.clockInAt || null,
      todayWorkedMinutes: att.todayWorkedMinutes,
      canClockIn: att.canClockIn,
      canClockOut: att.canClockOut,
      blockedReason: att.blockedReason,
      approvalPending: att.pendingApprovals > 0,
    },
    tasks,
    reminders,
    unreadNotifications: att.unreadNotifications,
    refreshAfterSeconds: env.WIDGET_REFRESH_SECONDS,
  };

  // ETag built from stable state fields (NOT serverTimeUtc or growing minute count)
  const etagSource = JSON.stringify({
    workDate: summary.workDate,
    attStatus: summary.attendance.status,
    clockInAt: summary.attendance.clockInAt,
    approvalPending: summary.attendance.approvalPending,
    tasks,
    reminderIds: reminders.map((r) => `${r.id}:${r.dueAt}`),
    unreadNotifications: summary.unreadNotifications,
  });
  const etag = `W/"${crypto.createHash('sha1').update(etagSource).digest('hex')}"`;

  return { summary, etag };
}

async function getWidgetTasks({ userId, role, bucket = 'today' }, now = new Date()) {
  if (role !== ROLES.ENGINEER || !Complaint) return [];
  const engObjId = new mongoose.Types.ObjectId(String(userId));
  const filter = {
    $and: [
      { 'assignment.engineers.engineerId': engObjId, status: { $in: ENGINEER_OPEN_STATUSES } },
      buildEngineerBucketCondition(bucket, engObjId, now),
    ],
  };

  const docs = await Complaint.find(filter)
    .select('complaintNo title priority status assignment.scheduledStart location.area')
    .sort({ priorityRank: -1, 'assignment.scheduledStart': 1, createdAt: 1 })
    .limit(env.WIDGET_TASK_LIMIT)
    .lean();

  return docs.map((d) => ({
    id: String(d._id),
    number: d.complaintNo,
    title: d.title || 'Service task',
    priority: d.priority,
    status: d.status,
    scheduledStart: d.assignment?.scheduledStart || null,
    isOverdue: computeIsOverdue(d, now),
    area: d.location?.area || null,
  }));
}

module.exports = {
  getAttendanceWidget,
  getWidgetSummary,
  getWidgetTasks,
};
