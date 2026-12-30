const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { KraAssignment } = require('../models/KraAssignment');
const { PerformanceReview } = require('../models/PerformanceReview');
const {
  parseAndValidateRange,
  computeMetricsForUsers,
} = require('./performance.service');

async function buildLiveSnapshot(userId, periodStart, periodEnd, assignmentId = null) {
  const { fromKey, toKey, fromDate, toDate } = parseAndValidateRange(periodStart, periodEnd);
  const user = await User.findById(userId).select('name role').lean();
  if (!user) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);

  let assignment = null;
  if (assignmentId) {
    assignment = await KraAssignment.findById(assignmentId).lean();
  } else {
    assignment = await KraAssignment.findOne({
      userId,
      periodStart: { $lte: toKey },
      periodEnd: { $gte: fromKey },
    })
      .sort({ periodStart: -1 })
      .lean();
  }

  const targets = {};
  if (assignment) {
    for (const item of assignment.items || []) {
      if (item.metricKey && item.targetValue !== null && item.targetValue !== undefined) {
        targets[item.metricKey] = item.targetValue;
      }
    }
  }

  const metricsMap = await computeMetricsForUsers(
    [user],
    fromKey,
    toKey,
    fromDate,
    toDate,
    { [String(user._id)]: targets }
  );
  return {
    snapshot: metricsMap[String(user._id)] || [],
    assignmentId: assignment?._id || null,
  };
}

async function createReview({ body, actorId }) {
  if (String(body.userId) === String(actorId)) {
    throw new AppError(
      'You cannot create your own performance review',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }
  parseAndValidateRange(body.periodStart, body.periodEnd);

  const { snapshot, assignmentId } = await buildLiveSnapshot(
    body.userId,
    body.periodStart,
    body.periodEnd,
    body.assignmentId
  );

  try {
    return await PerformanceReview.create({
      userId: body.userId,
      periodStart: body.periodStart,
      periodEnd: body.periodEnd,
      assignmentId,
      snapshot,
      manualEntries: body.manualEntries || [],
      strengths: body.strengths || '',
      improvements: body.improvements || '',
      overallRemarks: body.overallRemarks || '',
      status: 'DRAFT',
      reviewerId: actorId,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'A performance review already exists for this employee and period',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function listReviews(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.userId) filter.userId = query.userId;
  if (query.status) filter.status = query.status;
  if (query.periodStart) filter.periodStart = { $gte: query.periodStart };
  if (query.periodEnd) filter.periodEnd = { $lte: query.periodEnd };

  const [items, total] = await Promise.all([
    PerformanceReview.find(filter)
      .populate('userId', 'name mobile role status')
      .populate('reviewerId', 'name role')
      .sort({ periodStart: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PerformanceReview.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function getReviewById(id) {
  const review = await PerformanceReview.findById(id)
    .populate('userId', 'name mobile role status')
    .populate('reviewerId', 'name role')
    .populate('assignmentId')
    .lean();
  if (!review) {
    throw new AppError('Performance review not found', 404, ERROR_CODES.NOT_FOUND);
  }

  // DRAFT shows live numbers; PUBLISHED shows frozen snapshot
  if (review.status === 'DRAFT') {
    const uid = review.userId?._id || review.userId;
    const aid = review.assignmentId?._id || review.assignmentId || null;
    const { snapshot } = await buildLiveSnapshot(uid, review.periodStart, review.periodEnd, aid);
    review.snapshot = snapshot;
  }

  return review;
}

async function updateReview({ id, body, actorId }) {
  const review = await PerformanceReview.findById(id);
  if (!review) {
    throw new AppError('Performance review not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (String(review.userId) === String(actorId)) {
    throw new AppError(
      'You cannot edit your own performance review',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }
  if (review.status === 'PUBLISHED') {
    throw new AppError(
      'Published review is locked. Create a revision instead.',
      409,
      ERROR_CODES.REVIEW_LOCKED
    );
  }

  if (body.assignmentId !== undefined) review.assignmentId = body.assignmentId;
  if (body.manualEntries !== undefined) review.manualEntries = body.manualEntries;
  if (body.strengths !== undefined) review.strengths = body.strengths;
  if (body.improvements !== undefined) review.improvements = body.improvements;
  if (body.overallRemarks !== undefined) review.overallRemarks = body.overallRemarks;

  const { snapshot } = await buildLiveSnapshot(
    review.userId,
    review.periodStart,
    review.periodEnd,
    review.assignmentId
  );
  review.snapshot = snapshot;
  await review.save();
  return review;
}

async function publishReview({ id, actorId }) {
  const review = await PerformanceReview.findById(id);
  if (!review) {
    throw new AppError('Performance review not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (String(review.userId) === String(actorId)) {
    throw new AppError(
      'You cannot publish your own performance review',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }
  if (review.status === 'PUBLISHED') {
    throw new AppError('Review is already published', 409, ERROR_CODES.REVIEW_LOCKED);
  }

  // Freeze snapshot at publish time
  const { snapshot } = await buildLiveSnapshot(
    review.userId,
    review.periodStart,
    review.periodEnd,
    review.assignmentId
  );
  review.snapshot = snapshot;
  review.status = 'PUBLISHED';
  review.publishedAt = new Date();
  await review.save();
  return review;
}

async function reviseReview({ id, body, actorId }) {
  const review = await PerformanceReview.findById(id);
  if (!review) {
    throw new AppError('Performance review not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (String(review.userId) === String(actorId)) {
    throw new AppError(
      'You cannot revise your own performance review',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }
  if (review.status !== 'PUBLISHED') {
    throw new AppError(
      'Only published reviews can be revised',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  // Preserve previous frozen snapshot inside revisions[]
  review.revisions.push({
    at: new Date(),
    by: actorId,
    reason: body.reason,
    snapshot: review.snapshot,
    manualEntries: review.manualEntries,
    strengths: review.strengths,
    improvements: review.improvements,
    overallRemarks: review.overallRemarks,
  });

  if (body.manualEntries !== undefined) review.manualEntries = body.manualEntries;
  if (body.strengths !== undefined) review.strengths = body.strengths;
  if (body.improvements !== undefined) review.improvements = body.improvements;
  if (body.overallRemarks !== undefined) review.overallRemarks = body.overallRemarks;

  if (body.refreshSnapshot !== false) {
    const { snapshot } = await buildLiveSnapshot(
      review.userId,
      review.periodStart,
      review.periodEnd,
      review.assignmentId
    );
    review.snapshot = snapshot;
  }

  await review.save();
  return review;
}

async function listMyPublishedReviews(userId) {
  return PerformanceReview.find({ userId, status: 'PUBLISHED' })
    .populate('reviewerId', 'name role')
    .sort({ periodStart: -1 })
    .lean();
}

module.exports = {
  createReview,
  listReviews,
  getReviewById,
  updateReview,
  publishReview,
  reviseReview,
  listMyPublishedReviews,
};
