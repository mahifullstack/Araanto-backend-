const mongoose = require('mongoose');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds, getIstDateKey } = require('../utils/dates');
const { DAY_MS, safeDiffMs, computeAverage, computeMedian } = require('../utils/duration');
const { Complaint } = require('../models/Complaint');
const User = require('../models/User');
const { ServiceCategory } = require('../models/ServiceCategory');

const MAX_REPORT_DAYS = 366;

async function getTimeReport({ query }) {
  const now = new Date();
  const toStr = query.to || getIstDateKey(now);
  const fromStr = query.from || getIstDateKey(new Date(now.getTime() - 29 * DAY_MS));

  const { startOfDay: startDate } = getIstDayBounds(new Date(`${fromStr}T12:00:00+05:30`));
  const { endOfDay: endDate } = getIstDayBounds(new Date(`${toStr}T12:00:00+05:30`));

  if (startDate > endDate) {
    throw new AppError('from date must not be after to date', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const rangeDays = Math.ceil((endDate.getTime() - startDate.getTime() + 1) / DAY_MS);
  if (rangeDays > MAX_REPORT_DAYS) {
    throw new AppError(
      `Date range cannot exceed ${MAX_REPORT_DAYS} days`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const filter = {
    'times.resolvedAt': { $gte: startDate, $lte: endDate },
  };
  if (query.engineerId) {
    filter['assignment.engineers.engineerId'] = new mongoose.Types.ObjectId(query.engineerId);
  }
  if (query.categoryId) {
    filter.serviceCategoryId = new mongoose.Types.ObjectId(query.categoryId);
  }

  const docs = await Complaint.find(filter)
    .select('complaintNo createdAt times service assignment serviceCategoryId')
    .lean();

  const metricsOf = (d) => {
    const t = d.times || {};
    const startedAt = t.startedAt || d.service?.startedAt || null;
    const resolvedAt = t.resolvedAt || d.service?.completedAt || null;
    const responseMs = safeDiffMs(t.firstAssignedAt, d.createdAt, 'report:response');
    const serviceMs = safeDiffMs(resolvedAt, startedAt, 'report:service');
    const resolutionMs =
      typeof t.resolutionMs === 'number' && t.resolutionMs >= 0
        ? t.resolutionMs
        : safeDiffMs(resolvedAt, d.createdAt, 'report:resolution');
    return { responseMs, serviceMs, resolutionMs };
  };

  const summary = (list) => {
    const responses = [];
    const services = [];
    const resolutions = [];
    for (const d of list) {
      const m = metricsOf(d);
      if (m.responseMs !== null) responses.push(m.responseMs);
      if (m.serviceMs !== null) services.push(m.serviceMs);
      if (m.resolutionMs !== null) resolutions.push(m.resolutionMs);
    }
    return {
      count: list.length,
      avgResponseMs: computeAverage(responses),
      medianResponseMs: computeMedian(responses),
      avgServiceMs: computeAverage(services),
      medianServiceMs: computeMedian(services),
      avgResolutionMs: computeAverage(resolutions),
      medianResolutionMs: computeMedian(resolutions),
    };
  };

  // Group by engineer & category
  const byEngMap = new Map();
  const byCatMap = new Map();

  for (const d of docs) {
    const engs = d.assignment?.engineers || [];
    for (const e of engs) {
      const key = e.engineerId.toString();
      if (!byEngMap.has(key)) byEngMap.set(key, []);
      byEngMap.get(key).push(d);
    }
    const catKey = d.serviceCategoryId ? d.serviceCategoryId.toString() : 'UNCATEGORIZED';
    if (!byCatMap.has(catKey)) byCatMap.set(catKey, []);
    byCatMap.get(catKey).push(d);
  }

  const engIds = [...byEngMap.keys()];
  const catIds = [...byCatMap.keys()].filter((k) => k !== 'UNCATEGORIZED');

  const [engUsers, categories] = await Promise.all([
    engIds.length ? User.find({ _id: { $in: engIds } }).select('name').lean() : [],
    catIds.length ? ServiceCategory.find({ _id: { $in: catIds } }).select('name color').lean() : [],
  ]);

  const engNameMap = new Map(engUsers.map((u) => [u._id.toString(), u.name]));
  const catDocMap = new Map(categories.map((c) => [c._id.toString(), c]));

  const byEngineer = engIds.map((id) => ({
    engineerId: id,
    engineerName: engNameMap.get(id) || '',
    ...summary(byEngMap.get(id)),
  }));

  const byCategory = [...byCatMap.keys()].map((id) => ({
    categoryId: id === 'UNCATEGORIZED' ? null : id,
    categoryName: id === 'UNCATEGORIZED' ? 'Uncategorized' : catDocMap.get(id)?.name || '',
    ...summary(byCatMap.get(id)),
  }));

  return {
    range: { from: fromStr, to: toStr, days: rangeDays },
    overall: summary(docs),
    byEngineer,
    byCategory,
  };
}

module.exports = {
  getTimeReport,
};
