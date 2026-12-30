const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const performanceService = require('../services/performance.service');
const performanceReviewService = require('../services/performanceReview.service');

function assertEmployeeSelfViewEnabled() {
  if (!env.EMPLOYEE_CAN_VIEW_OWN_PERFORMANCE) {
    throw new AppError(
      'Employee performance self-view is currently disabled',
      403,
      ERROR_CODES.FEATURE_DISABLED
    );
  }
}

const listEmployees = asyncHandler(async (req, res) => {
  const { period, items, meta } = await performanceService.listEmployees(req.query);
  return sendSuccess(res, {
    message: 'Employee performance list fetched',
    data: { period, items },
    meta,
  });
});

const getEmployeeDetail = asyncHandler(async (req, res) => {
  const data = await performanceService.getEmployeeDetail(req.params.id, req.query);
  return sendSuccess(res, { message: 'Employee performance detail fetched', data });
});

const getEmployeeActivity = asyncHandler(async (req, res) => {
  const { type, period, items, meta } = await performanceService.getEmployeeActivity(
    req.params.id,
    req.query
  );
  return sendSuccess(res, {
    message: 'Employee activity fetched',
    data: { type, period, items },
    meta,
  });
});

const listMetrics = asyncHandler(async (_req, res) => {
  const metrics = performanceService.listMetrics();
  return sendSuccess(res, { message: 'Performance metrics fetched', data: { metrics } });
});

const getMyPerformance = asyncHandler(async (req, res) => {
  assertEmployeeSelfViewEnabled();
  const data = await performanceService.getEmployeeDetail(req.user.id, req.query);
  return sendSuccess(res, { message: 'My performance fetched', data });
});

const getMyReviews = asyncHandler(async (req, res) => {
  assertEmployeeSelfViewEnabled();
  const items = await performanceReviewService.listMyPublishedReviews(req.user.id);
  return sendSuccess(res, { message: 'My published reviews fetched', data: { items } });
});

module.exports = {
  listEmployees,
  getEmployeeDetail,
  getEmployeeActivity,
  listMetrics,
  getMyPerformance,
  getMyReviews,
};
