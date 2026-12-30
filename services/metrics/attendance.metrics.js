const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

let AttendanceSession = null;
let RegularisationRequest = null;
try {
  ({ AttendanceSession } = require('../../models/AttendanceSession'));
  ({ RegularisationRequest } = require('../../models/RegularisationRequest'));
} catch {
  AttendanceSession = null;
  RegularisationRequest = null;
}

function toObjectIds(userIds) {
  return userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
}

function emptyOut(userIds) {
  const out = {};
  for (const id of userIds) out[String(id)] = { value: 0, sampleSize: null };
  return out;
}

async function fetchApprovedSessionAgg(userIds, fromKey, toKey) {
  const objIds = toObjectIds(userIds);
  const rows = await AttendanceSession.aggregate([
    {
      $match: {
        userId: { $in: objIds },
        workDate: { $gte: fromKey, $lte: toKey },
        state: { $in: ['CLOSED', 'REGULARISED'] },
        'clockInApproval.status': { $in: ['NOT_REQUIRED', 'APPROVED'] },
        'clockOutApproval.status': { $in: ['NOT_REQUIRED', 'APPROVED'] },
      },
    },
    {
      $group: {
        _id: '$userId',
        days: { $addToSet: '$workDate' },
        minutes: { $sum: { $ifNull: ['$workedMinutes', 0] } },
        sessions: { $sum: 1 },
      },
    },
  ]);
  return rows;
}

const attendanceMetrics = [
  {
    key: 'presentDays',
    label: 'Present Days',
    unit: 'days',
    appliesToRoles: [ROLES.SALES, ROLES.ENGINEER],
    betterWhen: 'HIGHER',
    note: 'Distinct IST dates with approved attendance',
    available: () => Boolean(AttendanceSession),
    async getValues(userIds, _fromDate, _toDate, fromKey, toKey) {
      if (!AttendanceSession) return {};
      const out = emptyOut(userIds);
      const rows = await fetchApprovedSessionAgg(userIds, fromKey, toKey);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id] = { value: r.days.length, sampleSize: r.sessions };
      }
      return out;
    },
  },
  {
    key: 'workedHours',
    label: 'Worked Hours',
    unit: 'hours',
    appliesToRoles: [ROLES.SALES, ROLES.ENGINEER],
    betterWhen: 'HIGHER',
    note: 'Total approved worked hours',
    available: () => Boolean(AttendanceSession),
    async getValues(userIds, _fromDate, _toDate, fromKey, toKey) {
      if (!AttendanceSession) return {};
      const out = emptyOut(userIds);
      const rows = await fetchApprovedSessionAgg(userIds, fromKey, toKey);
      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) {
          out[id] = {
            value: Math.round((r.minutes / 60) * 100) / 100,
            sampleSize: r.sessions,
          };
        }
      }
      return out;
    },
  },
  {
    key: 'regularisations',
    label: 'Approved Regularisations',
    unit: 'requests',
    appliesToRoles: [ROLES.SALES, ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Approved regularisation requests in the period',
    available: () => Boolean(RegularisationRequest),
    async getValues(userIds, _fromDate, _toDate, fromKey, toKey) {
      if (!RegularisationRequest) return {};
      const objIds = toObjectIds(userIds);
      const out = emptyOut(userIds);

      const rows = await RegularisationRequest.aggregate([
        {
          $match: {
            userId: { $in: objIds },
            workDate: { $gte: fromKey, $lte: toKey },
            status: 'APPROVED',
          },
        },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]);

      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
];

module.exports = attendanceMetrics;
