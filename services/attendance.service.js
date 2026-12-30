const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDateKey } = require('../utils/dates');
const { toCsvBuffer } = require('../utils/spreadsheet');
const { AttendanceSession } = require('../models/AttendanceSession');
const { DutySession } = require('../models/DutySession');
const { hasCurrentConsent } = require('./tracking.service');
const { resolvePresenceType } = require('./presence.service');
const { computeSessionMinutes } = require('./workingHours.service');

function assertAttendanceRole(role) {
  if (!env.attendanceRoles.includes(role)) {
    throw new AppError(
      'Attendance tracking is not enabled for your role',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }
}

function buildPunchLocation(loc, now) {
  if (!loc) return { capturedAt: null };
  return {
    lat: loc.lat ?? null,
    lng: loc.lng ?? null,
    accuracyMeters: loc.accuracyMeters ?? null,
    isMocked: Boolean(loc.isMocked),
    addressText: loc.addressText || '',
    capturedAt: loc.capturedAt ? new Date(loc.capturedAt) : now,
  };
}

/**
 * Automatically marks an OPEN session older than MAX_SESSION_HOURS as INCOMPLETE.
 */
async function expireStaleOpenSession(userId, now = new Date()) {
  const maxMs = env.MAX_SESSION_HOURS * 60 * 60 * 1000;
  const open = await AttendanceSession.findOne({ userId, state: 'OPEN' });
  if (!open) return null;

  if (now.getTime() - open.clockInAt.getTime() >= maxMs) {
    const updated = await AttendanceSession.findOneAndUpdate(
      { _id: open._id, state: 'OPEN' },
      {
        $set: {
          state: 'INCOMPLETE',
          autoClosedReason: `MAX_SESSION_HOURS (${env.MAX_SESSION_HOURS}h) exceeded`,
        },
        $push: {
          audit: {
            action: 'AUTO_INCOMPLETE',
            by: null,
            at: now,
            before: { state: 'OPEN' },
            after: { state: 'INCOMPLETE' },
            note: `Auto-marked INCOMPLETE after ${env.MAX_SESSION_HOURS} hours`,
          },
        },
      },
      { new: true }
    );

    if (updated?.dutySessionId) {
      await DutySession.updateOne(
        { _id: updated.dutySessionId, endedAt: null },
        { $set: { endedAt: now, endReason: 'AUTO' } }
      );
    }
    return null;
  }

  return open;
}

async function clockIn({ userId, role, body = {}, now = new Date() }) {
  assertAttendanceRole(role);

  if (body.clientRequestId) {
    const existingByReq = await AttendanceSession.findOne({
      userId,
      clockInRequestId: body.clientRequestId,
    });
    if (existingByReq) {
      return { session: existingByReq, idempotent: true };
    }
  }

  const open = await expireStaleOpenSession(userId, now);
  if (open) {
    throw new AppError('You are already clocked in', 409, ERROR_CODES.ALREADY_CLOCKED_IN);
  }

  const { presence, officeId } = await resolvePresenceType(body.location);
  const needsApproval = env.attendanceApprovalRoles.includes(role);
  const workDate = getIstDateKey(now);

  let dutySessionId = null;
  if (env.LOCATION_TRACKING_ENABLED) {
    try {
      const consented = await hasCurrentConsent(userId);
      if (consented) {
        const activeDuty = await DutySession.findOne({ userId, endedAt: null });
        if (activeDuty) {
          dutySessionId = activeDuty._id;
        } else {
          const duty = await DutySession.create({
            userId,
            startedAt: now,
            source: 'ATTENDANCE',
          });
          dutySessionId = duty._id;
        }
      }
    } catch {
      // Duty linking is best-effort and must not block clock-in
    }
  }

  try {
    const session = await AttendanceSession.create({
      userId,
      roleSnapshot: role,
      workDate,
      state: 'OPEN',
      source: 'APP',
      clockInAt: now,
      clockInLocation: buildPunchLocation(body.location, now),
      clockInPresence: presence,
      clockInOfficeId: officeId,
      clockInApproval: { status: needsApproval ? 'PENDING' : 'NOT_REQUIRED' },
      clockInNote: body.note || '',
      clockInRequestId: body.clientRequestId || null,
      dutySessionId,
      audit: [
        {
          action: 'CLOCK_IN',
          by: userId,
          at: now,
          before: null,
          after: { clockInAt: now, presence, approvalStatus: needsApproval ? 'PENDING' : 'NOT_REQUIRED' },
          note: body.note || '',
        },
      ],
    });
    return { session, idempotent: false };
  } catch (err) {
    if (err && err.code === 11000) {
      if (body.clientRequestId) {
        const existingByReq = await AttendanceSession.findOne({
          userId,
          clockInRequestId: body.clientRequestId,
        });
        if (existingByReq) {
          return { session: existingByReq, idempotent: true };
        }
      }
      throw new AppError('You are already clocked in', 409, ERROR_CODES.ALREADY_CLOCKED_IN);
    }
    throw err;
  }
}

async function clockOut({ userId, role, body = {}, now = new Date() }) {
  assertAttendanceRole(role);

  if (body.clientRequestId) {
    const existingByReq = await AttendanceSession.findOne({
      userId,
      clockOutRequestId: body.clientRequestId,
    });
    if (existingByReq) {
      return { session: existingByReq, idempotent: true };
    }
  }

  const open = await expireStaleOpenSession(userId, now);
  if (!open) {
    throw new AppError('No active clock-in session found', 409, ERROR_CODES.NOT_CLOCKED_IN);
  }

  const { presence, officeId } = await resolvePresenceType(body.location);
  const needsApproval = env.attendanceApprovalRoles.includes(role);
  const workedMinutes = computeSessionMinutes(open.clockInAt, now);

  const updated = await AttendanceSession.findOneAndUpdate(
    { _id: open._id, state: 'OPEN' },
    {
      $set: {
        state: 'CLOSED',
        clockOutAt: now,
        clockOutLocation: buildPunchLocation(body.location, now),
        clockOutPresence: presence,
        clockOutOfficeId: officeId,
        clockOutApproval: { status: needsApproval ? 'PENDING' : 'NOT_REQUIRED' },
        clockOutNote: body.note || '',
        clockOutRequestId: body.clientRequestId || null,
        workedMinutes,
      },
      $push: {
        audit: {
          action: 'CLOCK_OUT',
          by: userId,
          at: now,
          before: { state: 'OPEN' },
          after: {
            state: 'CLOSED',
            clockOutAt: now,
            workedMinutes,
            presence,
            approvalStatus: needsApproval ? 'PENDING' : 'NOT_REQUIRED',
          },
          note: body.note || '',
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('No active clock-in session found', 409, ERROR_CODES.NOT_CLOCKED_IN);
  }

  if (updated.dutySessionId) {
    await DutySession.updateOne(
      { _id: updated.dutySessionId, endedAt: null },
      { $set: { endedAt: now, endReason: 'USER' } }
    );
  }

  return { session: updated, idempotent: false };
}

async function getToday(userId, now = new Date()) {
  const openSession = await expireStaleOpenSession(userId, now);
  const workDate = getIstDateKey(now);
  const sessions = await AttendanceSession.find({ userId, workDate })
    .sort({ clockInAt: -1 })
    .lean();

  return {
    workDate,
    isClockedIn: Boolean(openSession),
    openSession: openSession ? openSession.toObject() : null,
    sessions,
  };
}

function buildListFilter(query = {}) {
  const filter = {};
  if (query.userId) filter.userId = query.userId;
  if (query.role) filter.roleSnapshot = String(query.role).toUpperCase();
  if (query.state) filter.state = query.state;
  if (query.date) filter.workDate = query.date;
  if (query.from || query.to) {
    filter.workDate = {};
    if (query.from) filter.workDate.$gte = query.from;
    if (query.to) filter.workDate.$lte = query.to;
  }
  if (query.presence) filter.clockInPresence = query.presence;
  if (query.approvalStatus) {
    filter.$or = [
      { 'clockInApproval.status': query.approvalStatus },
      { 'clockOutApproval.status': query.approvalStatus },
    ];
  }
  return filter;
}

async function listMySessions(userId, query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = { userId, ...buildListFilter({ ...query, userId: undefined }) };

  const [items, total] = await Promise.all([
    AttendanceSession.find(filter)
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

async function listAdminSessions(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = buildListFilter(query);

  const [items, total] = await Promise.all([
    AttendanceSession.find(filter)
      .populate('userId', 'name mobile email role')
      .populate('clockInOfficeId', 'name')
      .populate('clockOutOfficeId', 'name')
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

async function getSessionById(id) {
  const session = await AttendanceSession.findById(id)
    .populate('userId', 'name mobile email role')
    .populate('clockInOfficeId', 'name address radiusMeters')
    .populate('clockOutOfficeId', 'name address radiusMeters')
    .populate('clockInApproval.decidedBy', 'name role')
    .populate('clockOutApproval.decidedBy', 'name role')
    .lean();
  if (!session) {
    throw new AppError('Attendance session not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return session;
}

async function getLivePresence(date = getIstDateKey()) {
  const sessions = await AttendanceSession.find({ workDate: date })
    .populate('userId', 'name mobile role')
    .sort({ clockInAt: -1 })
    .lean();

  const summary = {
    date,
    totalSessions: sessions.length,
    openCount: 0,
    closedCount: 0,
    incompleteCount: 0,
    inOfficeCount: 0,
    onFieldCount: 0,
    unknownCount: 0,
    employees: [],
  };

  for (const s of sessions) {
    if (s.state === 'OPEN') summary.openCount += 1;
    else if (s.state === 'INCOMPLETE') summary.incompleteCount += 1;
    else summary.closedCount += 1;

    const latestPresence = s.clockOutPresence || s.clockInPresence || 'UNKNOWN';
    if (latestPresence === 'IN_OFFICE') summary.inOfficeCount += 1;
    else if (latestPresence === 'ON_FIELD') summary.onFieldCount += 1;
    else summary.unknownCount += 1;

    summary.employees.push({
      sessionId: s._id,
      user: s.userId,
      role: s.roleSnapshot,
      state: s.state,
      presence: latestPresence,
      clockInAt: s.clockInAt,
      clockOutAt: s.clockOutAt,
      workedMinutes: s.workedMinutes,
    });
  }

  return summary;
}

async function exportCsv(query = {}) {
  const filter = buildListFilter(query);
  const sessions = await AttendanceSession.find(filter)
    .populate('userId', 'name mobile role')
    .sort({ workDate: -1, clockInAt: -1 })
    .limit(5000)
    .lean();

  const columns = [
    'workDate',
    'employeeName',
    'mobile',
    'role',
    'state',
    'clockInAt',
    'clockInPresence',
    'clockInApproval',
    'clockOutAt',
    'clockOutPresence',
    'clockOutApproval',
    'workedMinutes',
    'source',
  ];

  const rows = sessions.map((s) => ({
    workDate: s.workDate,
    employeeName: s.userId?.name || '',
    mobile: s.userId?.mobile || '',
    role: s.roleSnapshot,
    state: s.state,
    clockInAt: s.clockInAt ? new Date(s.clockInAt).toISOString() : '',
    clockInPresence: s.clockInPresence || '',
    clockInApproval: s.clockInApproval?.status || '',
    clockOutAt: s.clockOutAt ? new Date(s.clockOutAt).toISOString() : '',
    clockOutPresence: s.clockOutPresence || '',
    clockOutApproval: s.clockOutApproval?.status || '',
    workedMinutes: s.workedMinutes ?? '',
    source: s.source,
  }));

  return toCsvBuffer(columns, rows);
}

module.exports = {
  clockIn,
  clockOut,
  getToday,
  listMySessions,
  listAdminSessions,
  getSessionById,
  getLivePresence,
  exportCsv,
  expireStaleOpenSession,
};
