const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

let Complaint = null;
try {
  ({ Complaint } = require('../../models/Complaint'));
} catch {
  Complaint = null;
}

const HOUR_MS = 60 * 60 * 1000;

function toObjectIds(userIds) {
  return userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

const serviceMetrics = [
  {
    key: 'avgResponseHours',
    label: 'Avg Response Time (team context)',
    unit: 'hours',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Team context: ticket creation to first assignment',
    available: () => Boolean(Complaint),
    async getValues(userIds, fromDate, toDate) {
      if (!Complaint) return {};
      const objIds = toObjectIds(userIds);
      const idSet = new Set(userIds.map(String));
      const buckets = {};
      for (const id of userIds) buckets[String(id)] = [];

      const docs = await Complaint.find({
        'assignment.engineers.engineerId': { $in: objIds },
        'times.firstAssignedAt': { $gte: fromDate, $lte: toDate },
      })
        .select('createdAt times.firstAssignedAt assignment.engineers.engineerId')
        .lean();

      for (const doc of docs) {
        if (!doc.createdAt || !doc.times?.firstAssignedAt) continue;
        const hrs = Math.max(
          0,
          (new Date(doc.times.firstAssignedAt).getTime() - new Date(doc.createdAt).getTime()) /
            HOUR_MS
        );
        for (const e of doc.assignment?.engineers || []) {
          const eid = String(e.engineerId);
          if (idSet.has(eid)) buckets[eid].push(hrs);
        }
      }

      const out = {};
      for (const id of userIds) {
        const arr = buckets[String(id)];
        out[String(id)] = arr.length
          ? { value: round2(arr.reduce((a, b) => a + b, 0) / arr.length), sampleSize: arr.length }
          : { value: null, sampleSize: 0 };
      }
      return out;
    },
  },
  {
    key: 'avgServiceHours',
    label: 'Avg Service Time',
    unit: 'hours',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Start of service to completion',
    available: () => Boolean(Complaint),
    async getValues(userIds, fromDate, toDate) {
      if (!Complaint) return {};
      const objIds = toObjectIds(userIds);
      const idSet = new Set(userIds.map(String));
      const buckets = {};
      for (const id of userIds) buckets[String(id)] = [];

      const docs = await Complaint.find({
        'assignment.engineers.engineerId': { $in: objIds },
        $or: [
          { 'service.completedAt': { $gte: fromDate, $lte: toDate } },
          { 'times.resolvedAt': { $gte: fromDate, $lte: toDate } },
        ],
      })
        .select('service.startedAt service.completedAt times.startedAt times.resolvedAt assignment.engineers.engineerId')
        .lean();

      for (const doc of docs) {
        const start = doc.service?.startedAt || doc.times?.startedAt;
        const end = doc.service?.completedAt || doc.times?.resolvedAt;
        if (!start || !end) continue;
        const hrs = Math.max(0, (new Date(end).getTime() - new Date(start).getTime()) / HOUR_MS);
        for (const e of doc.assignment?.engineers || []) {
          const eid = String(e.engineerId);
          if (idSet.has(eid)) buckets[eid].push(hrs);
        }
      }

      const out = {};
      for (const id of userIds) {
        const arr = buckets[String(id)];
        out[String(id)] = arr.length
          ? { value: round2(arr.reduce((a, b) => a + b, 0) / arr.length), sampleSize: arr.length }
          : { value: null, sampleSize: 0 };
      }
      return out;
    },
  },
];

module.exports = serviceMetrics;
