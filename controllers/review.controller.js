const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES, ROLES } = require('../config/constants');
const { NotificationSetting } = require('../models/NotificationSetting');
const { ReviewShare } = require('../models/ReviewShare');
const { Complaint } = require('../models/Complaint');
const { notify } = require('../services/notifications/events');

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MAX_SHARES = 2;

const updateReviewSettings = asyncHandler(async (req, res) => {
  const doc = await NotificationSetting.findOneAndUpdate(
    { key: 'GLOBAL' },
    { $set: { googleReviewUrl: req.body.googleReviewUrl, updatedBy: req.user.id } },
    { upsert: true, new: true }
  );
  return sendSuccess(res, {
    message: 'Google review link updated',
    data: { googleReviewUrl: doc.googleReviewUrl },
  });
});

const shareReviewLink = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.id).lean();
  if (!complaint) throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);

  if (!['COMPLETED', 'CLOSED'].includes(complaint.status)) {
    throw new AppError(
      'Review link can only be shared after ticket completion',
      409,
      ERROR_CODES.TICKET_NOT_COMPLETED
    );
  }

  if (req.user.role === ROLES.ENGINEER) {
    const isAssigned = (complaint.assignment?.engineers || []).some(
      (e) => String(e.engineerId) === String(req.user.id)
    );
    if (!isAssigned) {
      throw new AppError('You can only share review links for your own tickets', 403, ERROR_CODES.FORBIDDEN);
    }
  }

  const settings = await NotificationSetting.findOne({ key: 'GLOBAL' }).lean();
  const reviewUrl = settings?.googleReviewUrl || '';
  if (!reviewUrl) {
    throw new AppError('Google review link is not configured', 409, ERROR_CODES.REVIEW_LINK_NOT_SET);
  }

  const now = new Date();
  let share = await ReviewShare.findOne({ complaintId: complaint._id });
  if (share) {
    if (share.shareCount >= MAX_SHARES) {
      throw new AppError(
        `Review link already shared maximum ${MAX_SHARES} times`,
        429,
        ERROR_CODES.REVIEW_SHARE_LIMIT
      );
    }
    if (now.getTime() - new Date(share.lastSharedAt).getTime() < COOLDOWN_MS) {
      throw new AppError(
        'Review link can only be shared again after 24 hours',
        429,
        ERROR_CODES.REVIEW_SHARE_LIMIT
      );
    }
    share.shareCount += 1;
    share.lastSharedAt = now;
    share.sharedBy = req.user.id;
    await share.save();
  } else {
    share = await ReviewShare.create({
      complaintId: complaint._id,
      customerId: complaint.customerId,
      sharedBy: req.user.id,
      shareCount: 1,
      firstSharedAt: now,
      lastSharedAt: now,
    });
  }

  await notify('REVIEW_LINK', {
    userId: complaint.customerId,
    number: complaint.complaintNo,
    reviewUrl,
    refModel: 'Complaint',
    refId: complaint._id,
    version: share.shareCount,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Google review link shared',
    data: { reviewShare: share, reviewUrl },
  });
});

const markReviewOpened = asyncHandler(async (req, res) => {
  const share = await ReviewShare.findOneAndUpdate(
    { _id: req.params.id, customerId: req.user.id },
    { $set: { openedAt: new Date() } },
    { new: true }
  );
  if (!share) throw new AppError('Review share not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Review link open recorded', data: { reviewShare: share } });
});

const listReviewShares = asyncHandler(async (_req, res) => {
  const items = await ReviewShare.find({})
    .populate('complaintId', 'complaintNo status')
    .populate('customerId', 'name mobile')
    .populate('sharedBy', 'name role')
    .sort({ lastSharedAt: -1 })
    .limit(100)
    .lean();
  return sendSuccess(res, { message: 'Review shares fetched', data: { items } });
});

module.exports = {
  updateReviewSettings,
  shareReviewLink,
  markReviewOpened,
  listReviewShares,
};
