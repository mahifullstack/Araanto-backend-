const { AttendanceSession } = require('../models/AttendanceSession');

/**
 * Single source of truth for session duration maths.
 */
function computeSessionMinutes(clockInAt, clockOutAt) {
  if (!clockInAt || !clockOutAt) return null;
  const start = new Date(clockInAt).getTime();
  const end = new Date(clockOutAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
  return Math.floor((end - start) / 60000);
}

function isApprovalAcceptable(approval) {
  if (!approval) return true;
  return approval.status === 'NOT_REQUIRED' || approval.status === 'APPROVED';
}

function buildDateFilter(from, to) {
  const filter = {};
  if (from || to) {
    filter.workDate = {};
    if (from) filter.workDate.$gte = from;
    if (to) filter.workDate.$lte = to;
  }
  return filter;
}

/**
 * Summarises working hours for a user across a date range (YYYY-MM-DD).
 */
async function getSummary({ userId, from, to }) {
  const filter = { userId, ...buildDateFilter(from, to) };
  const sessions = await AttendanceSession.find(filter).sort({ workDate: 1, clockInAt: 1 }).lean();

  let totalWorkedMinutes = 0;
  let approvedWorkedMinutes = 0;
  let pendingSessions = 0;
  let incompleteSessions = 0;
  let regularisedSessions = 0;
  const byDate = {};

  for (const s of sessions) {
    const mins = s.workedMinutes ?? (s.clockOutAt ? computeSessionMinutes(s.clockInAt, s.clockOutAt) : 0);
    const isApproved =
      (s.state === 'CLOSED' || s.state === 'REGULARISED') &&
      isApprovalAcceptable(s.clockInApproval) &&
      isApprovalAcceptable(s.clockOutApproval);

    if (s.clockInApproval?.status === 'PENDING' || s.clockOutApproval?.status === 'PENDING') {
      pendingSessions += 1;
    }
    if (s.state === 'INCOMPLETE') incompleteSessions += 1;
    if (s.state === 'REGULARISED') regularisedSessions += 1;

    totalWorkedMinutes += mins || 0;
    if (isApproved) approvedWorkedMinutes += mins || 0;

    if (!byDate[s.workDate]) {
      byDate[s.workDate] = { workDate: s.workDate, workedMinutes: 0, approvedMinutes: 0, sessions: 0 };
    }
    byDate[s.workDate].workedMinutes += mins || 0;
    if (isApproved) byDate[s.workDate].approvedMinutes += mins || 0;
    byDate[s.workDate].sessions += 1;
  }

  return {
    userId: String(userId),
    from: from || null,
    to: to || null,
    totalSessions: sessions.length,
    totalWorkedMinutes,
    approvedWorkedMinutes,
    pendingSessions,
    incompleteSessions,
    regularisedSessions,
    days: Object.values(byDate),
  };
}

/**
 * Contract export for future Module 4.24 (Payroll & Leave).
 * Returns approved attendance sessions and total worked minutes in [from, to].
 */
async function getApprovedAttendance(userId, from, to) {
  const filter = {
    userId,
    state: { $in: ['CLOSED', 'REGULARISED'] },
    'clockInApproval.status': { $in: ['NOT_REQUIRED', 'APPROVED'] },
    'clockOutApproval.status': { $in: ['NOT_REQUIRED', 'APPROVED'] },
    ...buildDateFilter(from, to),
  };

  const sessions = await AttendanceSession.find(filter)
    .sort({ workDate: 1, clockInAt: 1 })
    .lean();

  let totalWorkedMinutes = 0;
  const daysSet = new Set();
  for (const s of sessions) {
    const mins = s.workedMinutes ?? computeSessionMinutes(s.clockInAt, s.clockOutAt);
    totalWorkedMinutes += mins || 0;
    daysSet.add(s.workDate);
  }

  return {
    userId: String(userId),
    from: from || null,
    to: to || null,
    totalDays: daysSet.size,
    totalWorkedMinutes,
    sessions,
  };
}

module.exports = {
  computeSessionMinutes,
  getSummary,
  getApprovedAttendance,
};
