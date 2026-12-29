/* eslint-disable no-console */
const mongoose = require('mongoose');
const { env } = require('../config/env');
const { connectDB } = require('../config/db');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { ComplaintActivity } = require('../models/ComplaintActivity');
const { safeDiffMs } = require('../utils/duration');

async function backfillTicketTimes({ dryRun = false } = {}) {
  const complaints = await Complaint.find({});
  let updatedCount = 0;

  for (const c of complaints) {
    const times = c.times || {};
    const setPatch = {};

    // firstAssignedAt & lastAssignedAt from assignmentHistory (only if missing)
    const assignEvents = (c.assignmentHistory || []).filter(
      (h) => h.action === 'ASSIGNED' || h.action === 'CHANGED'
    );
    if (!times.firstAssignedAt && assignEvents.length > 0) {
      const sorted = [...assignEvents].sort((a, b) => new Date(a.at) - new Date(b.at));
      setPatch['times.firstAssignedAt'] = sorted[0].at;
    }
    if (!times.lastAssignedAt && assignEvents.length > 0) {
      const sorted = [...assignEvents].sort((a, b) => new Date(b.at) - new Date(a.at));
      setPatch['times.lastAssignedAt'] = sorted[0].at;
    }

    // startedAt mirror from service.startedAt
    if (!times.startedAt && c.service?.startedAt) {
      setPatch['times.startedAt'] = c.service.startedAt;
    }

    // resolvedAt & resolutionMs from service.completedAt
    if (!times.resolvedAt && c.service?.completedAt) {
      setPatch['times.resolvedAt'] = c.service.completedAt;
    }

    const effectiveResolvedAt = times.resolvedAt || c.service?.completedAt || null;
    if (
      c.status !== COMPLAINT_STATUS.CANCELLED &&
      (times.resolutionMs === null || times.resolutionMs === undefined) &&
      effectiveResolvedAt &&
      c.createdAt
    ) {
      const resMs = safeDiffMs(effectiveResolvedAt, c.createdAt, `backfill:${c.complaintNo}`);
      if (resMs !== null) {
        setPatch['times.resolutionMs'] = resMs;
      }
    }

    // cancelledAt mirror from Complaint.cancelledAt
    if (!times.cancelledAt && c.cancelledAt) {
      setPatch['times.cancelledAt'] = c.cancelledAt;
    }

    // Fallback to ComplaintActivity only if still missing
    if (!times.firstAssignedAt && !setPatch['times.firstAssignedAt']) {
      const act = await ComplaintActivity.findOne({
        complaintId: c._id,
        toStatus: COMPLAINT_STATUS.ASSIGNED,
      })
        .sort({ createdAt: 1 })
        .lean();
      if (act) {
        setPatch['times.firstAssignedAt'] = act.createdAt;
        if (!times.lastAssignedAt && !setPatch['times.lastAssignedAt']) {
          setPatch['times.lastAssignedAt'] = act.createdAt;
        }
      }
    }

    if (Object.keys(setPatch).length > 0) {
      updatedCount += 1;
      if (dryRun) {
        console.log(`[DRY-RUN] ${c.complaintNo}:`, setPatch);
      } else {
        await Complaint.updateOne({ _id: c._id }, { $set: setPatch });
      }
    }
  }

  return { scanned: complaints.length, updated: updatedCount, dryRun };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  (async () => {
    try {
      await connectDB(env.MONGO_URI);
      const result = await backfillTicketTimes({ dryRun });
      console.log('Backfill ticket times complete:', result);
    } catch (err) {
      console.error('Backfill failed:', err.message);
      process.exitCode = 1;
    } finally {
      await mongoose.disconnect();
    }
  })();
}

module.exports = { backfillTicketTimes };
