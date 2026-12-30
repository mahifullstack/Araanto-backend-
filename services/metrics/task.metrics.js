const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

let Complaint = null;
try {
  ({ Complaint } = require('../../models/Complaint'));
} catch {
  Complaint = null;
}

function toObjectIds(userIds) {
  return userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
}

function emptyCounts(userIds) {
  const out = {};
  for (const id of userIds) out[String(id)] = { value: 0, sampleSize: null };
  return out;
}

const taskMetrics = [
  {
    key: 'completedTasks',
    label: 'Completed Tasks',
    unit: 'tasks',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'HIGHER',
    note: 'Jobs completed in the period (each reopen cycle counted once)',
    available: () => Boolean(Complaint),
    async getValues(userIds, fromDate, toDate) {
      if (!Complaint) return {};
      const idSet = new Set(userIds.map(String));
      const objIds = toObjectIds(userIds);
      const out = emptyCounts(userIds);

      const docs = await Complaint.find({
        'assignment.engineers.engineerId': { $in: objIds },
        $or: [
          {
            status: { $in: ['COMPLETED', 'CLOSED'] },
            $or: [
              { 'times.resolvedAt': { $gte: fromDate, $lte: toDate } },
              { 'service.completedAt': { $gte: fromDate, $lte: toDate } },
            ],
          },
          { 'closureHistory.resolvedAt': { $gte: fromDate, $lte: toDate } },
        ],
      })
        .select('cycle assignment.engineers.engineerId status times.resolvedAt service.completedAt closureHistory.cycle closureHistory.resolvedAt')
        .lean();

      const seen = new Set();
      for (const doc of docs) {
        const engIds = (doc.assignment?.engineers || [])
          .map((e) => String(e.engineerId))
          .filter((id) => idSet.has(id));

        const historyCycles = (doc.closureHistory || []).filter(
          (h) => h.resolvedAt && h.resolvedAt >= fromDate && h.resolvedAt <= toDate
        );
        for (const h of historyCycles) {
          for (const eid of engIds) {
            const k = `${doc._id}:${h.cycle}:${eid}`;
            if (!seen.has(k)) {
              seen.add(k);
              out[eid].value += 1;
            }
          }
        }

        const currentResolvedAt = doc.times?.resolvedAt || doc.service?.completedAt;
        if (
          ['COMPLETED', 'CLOSED'].includes(doc.status) &&
          currentResolvedAt &&
          currentResolvedAt >= fromDate &&
          currentResolvedAt <= toDate
        ) {
          for (const eid of engIds) {
            const k = `${doc._id}:${doc.cycle || 1}:${eid}`;
            if (!seen.has(k)) {
              seen.add(k);
              out[eid].value += 1;
            }
          }
        }
      }
      return out;
    },
  },
  {
    key: 'pendingTasks',
    label: 'Pending Tasks (current)',
    unit: 'tasks',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Open jobs as of now',
    available: () => Boolean(Complaint),
    async getValues(userIds) {
      if (!Complaint) return {};
      const objIds = toObjectIds(userIds);
      const out = emptyCounts(userIds);

      const rows = await Complaint.aggregate([
        {
          $match: {
            status: { $in: ['ASSIGNED', 'IN_PROGRESS'] },
            'assignment.engineers.engineerId': { $in: objIds },
          },
        },
        { $unwind: '$assignment.engineers' },
        { $match: { 'assignment.engineers.engineerId': { $in: objIds } } },
        { $group: { _id: '$assignment.engineers.engineerId', count: { $sum: 1 } } },
      ]);

      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
  {
    key: 'overdueTasks',
    label: 'Overdue Tasks (current)',
    unit: 'tasks',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Open jobs past scheduled start as of now',
    available: () => Boolean(Complaint),
    async getValues(userIds) {
      if (!Complaint) return {};
      const objIds = toObjectIds(userIds);
      const now = new Date();
      const out = emptyCounts(userIds);

      const rows = await Complaint.aggregate([
        {
          $match: {
            status: { $in: ['ASSIGNED', 'IN_PROGRESS'] },
            'assignment.scheduledStart': { $lt: now },
            'assignment.engineers.engineerId': { $in: objIds },
          },
        },
        { $unwind: '$assignment.engineers' },
        { $match: { 'assignment.engineers.engineerId': { $in: objIds } } },
        { $group: { _id: '$assignment.engineers.engineerId', count: { $sum: 1 } } },
      ]);

      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
  {
    key: 'reassignedAway',
    label: 'Reassigned Away',
    unit: 'events',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'LOWER',
    note: 'Times removed from a job during the period',
    available: () => Boolean(Complaint),
    async getValues(userIds, fromDate, toDate) {
      if (!Complaint) return {};
      const objIds = toObjectIds(userIds);
      const out = emptyCounts(userIds);

      const rows = await Complaint.aggregate([
        { $match: { 'assignmentHistory.at': { $gte: fromDate, $lte: toDate } } },
        { $unwind: '$assignmentHistory' },
        { $match: { 'assignmentHistory.at': { $gte: fromDate, $lte: toDate } } },
        { $unwind: '$assignmentHistory.removed' },
        { $match: { 'assignmentHistory.removed': { $in: objIds } } },
        { $group: { _id: '$assignmentHistory.removed', count: { $sum: 1 } } },
      ]);

      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) out[id].value = r.count;
      }
      return out;
    },
  },
];

module.exports = taskMetrics;
