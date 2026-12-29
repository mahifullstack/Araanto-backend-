const mongoose = require('mongoose');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/dates');
const { safeDiffMs, computeAverage, computeMedian } = require('../utils/duration');
const { Repair, REPAIR_STATUS } = require('../models/Repair');

async function getRepairReport({ type, query = {} }) {
  const filter = {};
  if (query.categoryId) filter.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  if (query.locationId) filter['currentLocation.locationId'] = new mongoose.Types.ObjectId(query.locationId);
  if (query.responsibleId) filter['responsible.userIds'] = new mongoose.Types.ObjectId(query.responsibleId);
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = getIstDayBounds(new Date(`${query.from}T12:00:00+05:30`)).startOfDay;
    if (query.to) filter.createdAt.$lte = getIstDayBounds(new Date(`${query.to}T12:00:00+05:30`)).endOfDay;
  }

  const openStatuses = { $nin: [REPAIR_STATUS.CLOSED, REPAIR_STATUS.CANCELLED] };

  if (type === 'pending') {
    const docs = await Repair.find({ ...filter, status: openStatuses })
      .sort({ createdAt: 1 })
      .select('repairNo itemName status priority customerId expectedCompletionDate lastProgressAt createdAt')
      .lean();
    return { type, count: docs.length, items: docs };
  }

  if (type === 'by-category') {
    const rows = await Repair.aggregate([
      { $match: filter },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]);
    return { type, items: rows.map((r) => ({ categoryId: r._id, count: r.count })) };
  }

  if (type === 'by-location') {
    const rows = await Repair.aggregate([
      { $match: filter },
      { $group: { _id: '$currentLocation.type', count: { $sum: 1 } } },
    ]);
    return { type, items: rows.map((r) => ({ locationType: r._id, count: r.count })) };
  }

  if (type === 'by-responsible') {
    const rows = await Repair.aggregate([
      { $match: filter },
      { $unwind: '$responsible.userIds' },
      { $group: { _id: '$responsible.userIds', count: { $sum: 1 } } },
    ]);
    return { type, items: rows.map((r) => ({ userId: r._id, count: r.count })) };
  }

  if (type === 'turnaround') {
    const docs = await Repair.find({ ...filter, 'completion.completedAt': { $ne: null } })
      .select('createdAt completion.completedAt repairNo')
      .lean();
    const durations = docs
      .map((d) => safeDiffMs(d.completion.completedAt, d.createdAt, `repair:${d.repairNo}`))
      .filter((v) => v !== null);
    return {
      type,
      count: durations.length,
      avgTurnaroundMs: computeAverage(durations),
      medianTurnaroundMs: computeMedian(durations),
    };
  }

  if (type === 'materials') {
    const docs = await Repair.find(filter)
      .select('repairNo itemName materials challanIds status')
      .lean();
    return { type, count: docs.length, items: docs };
  }

  throw new AppError(`Unknown repair report type: ${type}`, 422, ERROR_CODES.VALIDATION_ERROR);
}

module.exports = { getRepairReport };
