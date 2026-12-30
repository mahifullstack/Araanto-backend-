const crypto = require('crypto');
const { env } = require('../config/env');
const { getIstDateKey } = require('../utils/dates');
const { AttendanceSession } = require('../models/AttendanceSession');
const { RegularisationRequest } = require('../models/RegularisationRequest');
const { expireStaleOpenSession } = require('./attendance.service');
const { computeSessionMinutes } = require('./workingHours.service');

let Notification = null;
try {
  Notification = require('../models/Notification');
} catch {
  Notification = null;
}

/**
 * Computes the lightweight attendance widget payload for an authenticated employee.
 * Uses server time exclusively; no coordinates or salary data returned.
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

  // If an open session started yesterday, include its running duration too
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

  // Weak ETag based on stable state fields (excluding exact millisecond serverTimeUtc)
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

module.exports = { getAttendanceWidget };
