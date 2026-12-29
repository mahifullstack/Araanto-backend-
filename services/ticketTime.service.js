const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { DAY_MS, safeDiffMs, formatAgeLabel, parseAgePresets } = require('../utils/duration');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const User = require('../models/User');
const { ServiceCategory } = require('../models/ServiceCategory');

const NON_OPEN_STATUSES = Object.freeze([
  COMPLAINT_STATUS.COMPLETED,
  COMPLAINT_STATUS.CLOSED,
  COMPLAINT_STATUS.CANCELLED,
]);

/**
 * Single shared calculation function for ticket durations & milestones.
 * Always computes calendar time (24x7). Missing/negative values yield null.
 */
function computeTimeInfo(complaint, now = new Date()) {
  if (!complaint) return null;
  const createdAt = complaint.createdAt ? new Date(complaint.createdAt) : null;
  const times = complaint.times || {};
  const service = complaint.service || {};

  const firstAssignedAt = times.firstAssignedAt ? new Date(times.firstAssignedAt) : null;
  const acceptedAt = times.acceptedAt ? new Date(times.acceptedAt) : null;
  const visitedAt = times.visitedAt ? new Date(times.visitedAt) : null;
  const startedAt = times.startedAt
    ? new Date(times.startedAt)
    : service.startedAt
      ? new Date(service.startedAt)
      : null;
  const resolvedAt = times.resolvedAt
    ? new Date(times.resolvedAt)
    : service.completedAt
      ? new Date(service.completedAt)
      : null;
  const closedAt = times.closedAt ? new Date(times.closedAt) : null;
  const cancelledAt = times.cancelledAt
    ? new Date(times.cancelledAt)
    : complaint.cancelledAt
      ? new Date(complaint.cancelledAt)
      : null;

  const isCancelled = complaint.status === COMPLAINT_STATUS.CANCELLED;
  const isOpen = !NON_OPEN_STATUSES.includes(complaint.status);

  const endTime = resolvedAt || cancelledAt || now;
  const ageMs = safeDiffMs(endTime, createdAt, `age:${complaint.complaintNo || complaint._id}`);
  const ageDays = ageMs !== null ? Math.floor(ageMs / DAY_MS) : null;
  const ageLabel = formatAgeLabel(ageMs);

  const responseMs = safeDiffMs(
    firstAssignedAt,
    createdAt,
    `response:${complaint.complaintNo || complaint._id}`
  );
  const serviceMs = safeDiffMs(
    resolvedAt,
    startedAt,
    `service:${complaint.complaintNo || complaint._id}`
  );
  const resolutionMs = isCancelled
    ? null
    : typeof times.resolutionMs === 'number' && times.resolutionMs >= 0
      ? times.resolutionMs
      : safeDiffMs(resolvedAt, createdAt, `resolution:${complaint.complaintNo || complaint._id}`);
  const closureMs = safeDiffMs(
    closedAt,
    createdAt,
    `closure:${complaint.complaintNo || complaint._id}`
  );

  return {
    createdAt,
    isOpen,
    ageMs,
    ageDays,
    ageLabel,
    firstAssignedAt,
    acceptedAt,
    visitedAt,
    startedAt,
    resolvedAt,
    closedAt,
    cancelledAt,
    responseMs,
    serviceMs,
    resolutionMs,
    closureMs,
  };
}

/**
 * Resolves ageFrom/ageTo or agePreset into { from, to } whole days inclusive.
 */
function resolveAgeRange({ ageFrom, ageTo, agePreset } = {}) {
  if (agePreset) {
    const presets = parseAgePresets(env.AGE_FILTER_PRESETS);
    const match = presets.find((p) => p.label === agePreset);
    if (!match) {
      throw new AppError(
        `Invalid agePreset "${agePreset}". Allowed: ${presets.map((p) => p.label).join(', ')}`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    return { from: match.from, to: match.to, label: match.label };
  }

  const hasFrom = ageFrom !== undefined && ageFrom !== null && ageFrom !== '';
  const hasTo = ageTo !== undefined && ageTo !== null && ageTo !== '';
  if (!hasFrom && !hasTo) return null;

  const from = hasFrom ? Number(ageFrom) : 0;
  const to = hasTo ? Number(ageTo) : null;

  if (!Number.isInteger(from) || from < 0) {
    throw new AppError('ageFrom must be a non-negative integer', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (to !== null && (!Number.isInteger(to) || to < from)) {
    throw new AppError(
      'ageTo must be an integer greater than or equal to ageFrom',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  return { from, to, label: to === null ? `${from}+` : `${from}-${to}` };
}

/**
 * Builds an index-friendly Mongo filter for age filtering.
 * - open tickets: converts day range to createdAt range
 * - resolved tickets: filters on stored times.resolutionMs
 */
function buildAgeFilterCondition({ ageFrom, ageTo, agePreset, ageState = 'open', now = new Date() }) {
  const range = resolveAgeRange({ ageFrom, ageTo, agePreset });
  if (!range) return null;

  if (ageState === 'resolved') {
    const cond = {
      status: { $in: [COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CLOSED] },
      'times.resolutionMs': { $gte: range.from * DAY_MS },
    };
    if (range.to !== null) {
      cond['times.resolutionMs'].$lt = (range.to + 1) * DAY_MS;
    }
    return cond;
  }

  // open tickets
  const createdCond = {
    $lte: new Date(now.getTime() - range.from * DAY_MS),
  };
  if (range.to !== null) {
    createdCond.$gt = new Date(now.getTime() - (range.to + 1) * DAY_MS);
  }
  return {
    status: { $nin: NON_OPEN_STATUSES },
    createdAt: createdCond,
  };
}

async function getAgingTickets({ query }) {
  const now = new Date();
  const ageState = query.ageState || 'open';
  const sort = query.sort === 'newest' ? { createdAt: -1, _id: -1 } : { createdAt: 1, _id: 1 };
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const filterParts = [];
  const ageCond = buildAgeFilterCondition({
    ageFrom: query.ageFrom,
    ageTo: query.ageTo,
    agePreset: query.agePreset,
    ageState,
    now,
  });

  if (ageCond) {
    filterParts.push(ageCond);
  } else if (ageState === 'resolved') {
    filterParts.push({ status: { $in: [COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CLOSED] } });
  } else {
    filterParts.push({ status: { $nin: NON_OPEN_STATUSES } });
  }

  if (query.status) filterParts.push({ status: query.status });
  if (query.priority) filterParts.push({ priority: query.priority });
  if (query.taskType) filterParts.push({ taskType: query.taskType });
  if (query.categoryId) filterParts.push({ serviceCategoryId: query.categoryId });
  if (query.engineerId) filterParts.push({ 'assignment.engineers.engineerId': query.engineerId });

  const finalFilter = filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

  const [docs, total] = await Promise.all([
    Complaint.find(finalFilter).sort(sort).skip(skip).limit(limit).lean(),
    Complaint.countDocuments(finalFilter),
  ]);

  const customerIds = [...new Set(docs.map((d) => d.customerId?.toString()).filter(Boolean))];
  const categoryIds = [...new Set(docs.map((d) => d.serviceCategoryId?.toString()).filter(Boolean))];
  const [customers, categories] = await Promise.all([
    customerIds.length ? User.find({ _id: { $in: customerIds } }).select('name mobile').lean() : [],
    categoryIds.length ? ServiceCategory.find({ _id: { $in: categoryIds } }).select('name color').lean() : [],
  ]);
  const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));
  const catMap = new Map(categories.map((c) => [c._id.toString(), c]));

  const tickets = docs.map((d) => {
    const cust = customerMap.get(d.customerId?.toString());
    const cat = d.serviceCategoryId ? catMap.get(d.serviceCategoryId.toString()) : null;
    return {
      id: d._id.toString(),
      complaintNo: d.complaintNo,
      taskType: d.taskType || 'COMPLAINT',
      title: d.title || '',
      status: d.status,
      priority: d.priority,
      customer: cust ? { id: cust._id.toString(), name: cust.name, mobile: cust.mobile } : null,
      category: cat ? { id: cat._id.toString(), name: cat.name, color: cat.color } : null,
      timeInfo: computeTimeInfo(d, now),
    };
  });

  return {
    tickets,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getAgingSummary({ query = {} }) {
  const now = new Date();
  const ageState = query.ageState || 'open';
  const presets = parseAgePresets(env.AGE_FILTER_PRESETS);

  const buckets = await Promise.all(
    presets.map(async (preset) => {
      const cond = buildAgeFilterCondition({
        agePreset: preset.label,
        ageState,
        now,
      });
      const parts = [cond];
      if (query.priority) parts.push({ priority: query.priority });
      if (query.taskType) parts.push({ taskType: query.taskType });
      if (query.categoryId) parts.push({ serviceCategoryId: query.categoryId });
      const count = await Complaint.countDocuments(parts.length === 1 ? parts[0] : { $and: parts });
      return { preset: preset.label, from: preset.from, to: preset.to, count };
    })
  );

  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  return { ageState, total, buckets };
}

module.exports = {
  NON_OPEN_STATUSES,
  computeTimeInfo,
  resolveAgeRange,
  buildAgeFilterCondition,
  getAgingTickets,
  getAgingSummary,
};
