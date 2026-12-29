const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const feedbackService = require('../services/feedback.service');

const submitFeedback = asyncHandler(async (req, res) => {
  const result = await feedbackService.submitFeedback({
    actor: req.user,
    complaintId: req.params.id,
    rating: req.body.rating,
    remarks: req.body.remarks || '',
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Feedback submitted successfully',
    data: result,
  });
});

const getMyFeedback = asyncHandler(async (req, res) => {
  const result = await feedbackService.getMyFeedback({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Feedback fetched successfully',
    data: result,
  });
});

const getEngineerReviewLink = asyncHandler(async (req, res) => {
  const result = await feedbackService.getEngineerReviewLink({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Review link fetched successfully',
    data: result,
  });
});

const recordEngineerReviewShare = asyncHandler(async (req, res) => {
  const result = await feedbackService.recordEngineerReviewShare({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Review link share recorded',
    data: result,
  });
});

const listFeedback = asyncHandler(async (req, res) => {
  const result = await feedbackService.listFeedback({ query: req.query });
  return sendSuccess(res, {
    message: 'Feedback list fetched successfully',
    data: { feedback: result.feedback },
    meta: result.meta,
  });
});

const getFeedbackSummary = asyncHandler(async (req, res) => {
  const summary = await feedbackService.getFeedbackSummary({ query: req.query });
  return sendSuccess(res, {
    message: 'Feedback summary fetched successfully',
    data: { summary },
  });
});

module.exports = {
  submitFeedback,
  getMyFeedback,
  getEngineerReviewLink,
  recordEngineerReviewShare,
  listFeedback,
  getFeedbackSummary,
};
