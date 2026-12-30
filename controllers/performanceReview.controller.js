const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const performanceReviewService = require('../services/performanceReview.service');

const createReview = asyncHandler(async (req, res) => {
  const review = await performanceReviewService.createReview({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Performance review draft created',
    data: { review },
  });
});

const listReviews = asyncHandler(async (req, res) => {
  const { items, meta } = await performanceReviewService.listReviews(req.query);
  return sendSuccess(res, { message: 'Performance reviews fetched', data: { items }, meta });
});

const getReviewById = asyncHandler(async (req, res) => {
  const review = await performanceReviewService.getReviewById(req.params.id);
  return sendSuccess(res, { message: 'Performance review fetched', data: { review } });
});

const updateReview = asyncHandler(async (req, res) => {
  const review = await performanceReviewService.updateReview({
    id: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Performance review updated', data: { review } });
});

const publishReview = asyncHandler(async (req, res) => {
  const review = await performanceReviewService.publishReview({
    id: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Performance review published', data: { review } });
});

const reviseReview = asyncHandler(async (req, res) => {
  const review = await performanceReviewService.reviseReview({
    id: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Performance review revised', data: { review } });
});

module.exports = {
  createReview,
  listReviews,
  getReviewById,
  updateReview,
  publishReview,
  reviseReview,
};
