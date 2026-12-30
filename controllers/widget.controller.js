const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const widgetService = require('../services/widget.service');
const widgetTokenService = require('../services/widgetToken.service');

const getAttendanceWidget = asyncHandler(async (req, res) => {
  const { payload, etag } = await widgetService.getAttendanceWidget(req.user.id);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache');
  if (req.headers['if-none-match'] && req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return sendSuccess(res, { message: 'Attendance widget summary fetched', data: payload });
});

const issueToken = asyncHandler(async (req, res) => {
  const data = await widgetTokenService.issueWidgetToken({
    userId: req.user.id,
    sessionFamilyId: req.user.sessionFamilyId,
    platform: req.body.platform,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Widget token issued', data });
});

const revokeToken = asyncHandler(async (req, res) => {
  const data = await widgetTokenService.revokeWidgetToken({
    userId: req.user.id,
    sessionFamilyId: req.user.sessionFamilyId,
  });
  return sendSuccess(res, { message: 'Widget token revoked', data });
});

const getWidgetSummary = asyncHandler(async (req, res) => {
  const { summary, etag } = await widgetService.getWidgetSummary({
    userId: req.user.id,
    role: req.user.role,
  });
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache');
  if (req.headers['if-none-match'] && req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return sendSuccess(res, { message: 'Widget summary fetched', data: summary });
});

const getWidgetTasks = asyncHandler(async (req, res) => {
  const items = await widgetService.getWidgetTasks({
    userId: req.user.id,
    role: req.user.role,
    bucket: req.query.bucket || 'today',
  });
  res.setHeader('Cache-Control', 'private, no-cache');
  return sendSuccess(res, { message: 'Widget tasks fetched', data: { items } });
});

module.exports = {
  getAttendanceWidget,
  issueToken,
  revokeToken,
  getWidgetSummary,
  getWidgetTasks,
};
