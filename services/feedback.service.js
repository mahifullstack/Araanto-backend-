const mongoose = require('mongoose');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/dates');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { Feedback } = require('../models/Feedback');
const User = require('../models/User');
const { ServiceCategory } = require('../models/ServiceCategory');
const settingService = require('./setting.service');

const COMPLETED_OR_CLOSED = [COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CLOSED];

function buildShareMessage(reviewUrl, complaintNo) {
  return `Thank you for choosing Araanto! Please share your experience for ticket ${complaintNo}: ${reviewUrl}`;
}

async function submitFeedback({ actor, complaintId, rating, remarks = '' }) {
  const complaint = await Complaint.findOne({ _id: complaintId, customerId: actor.id });
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (!COMPLETED_OR_CLOSED.includes(complaint.status)) {
    throw new AppError(
      'Feedback can only be submitted for COMPLETED or CLOSED tickets',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const cycle = complaint.cycle || 1;
  const engineerIds = (complaint.assignment?.engineers || []).map((e) => e.engineerId);

  let feedback;
  try {
    feedback = await Feedback.create({
      complaintId: complaint._id,
      cycle,
      customerId: actor.id,
      rating,
      remarks,
      engineerIds,
      serviceCategoryId: complaint.serviceCategoryId || null,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        'Feedback has already been submitted for this ticket cycle',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }

  // Always offer the Google Review link regardless of rating (no review gating)
  const reviewUrl = await settingService.getGoogleReviewUrl();

  return {
    feedback: feedback.toJSON(),
    googleReviewUrl: reviewUrl,
  };
}

async function getMyFeedback({ actor, complaintId }) {
  const complaint = await Complaint.findOne({ _id: complaintId, customerId: actor.id }).lean();
  if (!complaint) {
    throw new AppError('Ticket not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const feedback = await Feedback.find({ complaintId: complaint._id })
    .sort({ cycle: -1 })
    .lean();

  const reviewUrl = COMPLETED_OR_CLOSED.includes(complaint.status)
    ? await settingService.getGoogleReviewUrl()
    : null;

  return {
    feedback: feedback.map((f) => ({
      id: f._id.toString(),
      complaintId: f.complaintId.toString(),
      cycle: f.cycle,
      rating: f.rating,
      remarks: f.remarks,
      createdAt: f.createdAt,
    })),
    googleReviewUrl: reviewUrl,
  };
}

async function getEngineerReviewLink({ actor, complaintId }) {
  const complaint = await Complaint.findById(complaintId).lean();
  if (!complaint) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isAssigned = (complaint.assignment?.engineers || []).some(
    (e) => e.engineerId.toString() === actor.id
  );
  if (!isAssigned) {
    throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (!COMPLETED_OR_CLOSED.includes(complaint.status)) {
    throw new AppError(
      'Review link is available only after completion',
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  const reviewUrl = await settingService.getGoogleReviewUrl();
  if (!reviewUrl) {
    throw new AppError(
      'Google Review URL is not configured yet',
      409,
      ERROR_CODES.REVIEW_LINK_NOT_CONFIGURED
    );
  }

  return {
    url: reviewUrl,
    message: buildShareMessage(reviewUrl, complaint.complaintNo),
  };
}

async function recordEngineerReviewShare({ actor, complaintId }) {
  const { url, message } = await getEngineerReviewLink({ actor, complaintId });

  const now = new Date();
  const updated = await Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: {
        'review.linkSharedAt': now,
        'review.linkSharedBy': actor.id,
      },
      $inc: {
        'review.shareCount': 1,
      },
    },
    { new: true }
  ).select('review');

  return {
    url,
    message,
    review: {
      linkSharedAt: updated.review.linkSharedAt,
      linkSharedBy: updated.review.linkSharedBy,
      shareCount: updated.review.shareCount,
    },
  };
}

function buildDateFilter(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) {
    const { startOfDay } = getIstDayBounds(new Date(`${from}T12:00:00+05:30`));
    range.$gte = startOfDay;
  }
  if (to) {
    const { endOfDay } = getIstDayBounds(new Date(`${to}T12:00:00+05:30`));
    range.$lte = endOfDay;
  }
  return range;
}

async function listFeedback({ query }) {
  const filter = {};
  if (query.customerId) filter.customerId = new mongoose.Types.ObjectId(query.customerId);
  if (query.engineerId) filter.engineerIds = new mongoose.Types.ObjectId(query.engineerId);
  if (query.categoryId) filter.serviceCategoryId = new mongoose.Types.ObjectId(query.categoryId);
  if (query.rating) filter.rating = query.rating;
  const dateFilter = buildDateFilter(query.from, query.to);
  if (dateFilter) filter.createdAt = dateFilter;

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Feedback.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Feedback.countDocuments(filter),
  ]);

  return {
    feedback: docs.map((d) => ({
      id: d._id.toString(),
      complaintId: d.complaintId.toString(),
      cycle: d.cycle,
      customerId: d.customerId.toString(),
      rating: d.rating,
      remarks: d.remarks,
      engineerIds: (d.engineerIds || []).map((id) => id.toString()),
      serviceCategoryId: d.serviceCategoryId ? d.serviceCategoryId.toString() : null,
      createdAt: d.createdAt,
    })),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getFeedbackSummary({ query = {} }) {
  const filter = {};
  const dateFilter = buildDateFilter(query.from, query.to);
  if (dateFilter) filter.createdAt = dateFilter;

  const docs = await Feedback.find(filter).lean();
  const count = docs.length;
  const averageRating =
    count > 0 ? Number((docs.reduce((s, d) => s + d.rating, 0) / count).toFixed(2)) : null;

  const perRating = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const byEngMap = new Map();
  const byCatMap = new Map();

  for (const d of docs) {
    perRating[d.rating] = (perRating[d.rating] || 0) + 1;
    for (const eId of d.engineerIds || []) {
      const k = eId.toString();
      if (!byEngMap.has(k)) byEngMap.set(k, []);
      byEngMap.get(k).push(d.rating);
    }
    const catKey = d.serviceCategoryId ? d.serviceCategoryId.toString() : 'UNCATEGORIZED';
    if (!byCatMap.has(catKey)) byCatMap.set(catKey, []);
    byCatMap.get(catKey).push(d.rating);
  }

  const engIds = [...byEngMap.keys()];
  const catIds = [...byCatMap.keys()].filter((k) => k !== 'UNCATEGORIZED');

  const [engUsers, categories, reviewSharedCount] = await Promise.all([
    engIds.length ? User.find({ _id: { $in: engIds } }).select('name').lean() : [],
    catIds.length ? ServiceCategory.find({ _id: { $in: catIds } }).select('name').lean() : [],
    Complaint.countDocuments({ 'review.shareCount': { $gt: 0 } }),
  ]);

  const engNameMap = new Map(engUsers.map((u) => [u._id.toString(), u.name]));
  const catNameMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

  const avgOf = (arr) =>
    arr.length ? Number((arr.reduce((s, n) => s + n, 0) / arr.length).toFixed(2)) : null;

  return {
    count,
    averageRating,
    perRating,
    byEngineer: engIds.map((id) => ({
      engineerId: id,
      engineerName: engNameMap.get(id) || '',
      count: byEngMap.get(id).length,
      averageRating: avgOf(byEngMap.get(id)),
    })),
    byCategory: [...byCatMap.keys()].map((id) => ({
      categoryId: id === 'UNCATEGORIZED' ? null : id,
      categoryName: id === 'UNCATEGORIZED' ? 'Uncategorized' : catNameMap.get(id) || '',
      count: byCatMap.get(id).length,
      averageRating: avgOf(byCatMap.get(id)),
    })),
    reviewLinkSharedCount: reviewSharedCount,
  };
}

module.exports = {
  submitFeedback,
  getMyFeedback,
  getEngineerReviewLink,
  recordEngineerReviewShare,
  listFeedback,
  getFeedbackSummary,
};
