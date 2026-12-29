const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const trackingService = require('../services/tracking.service');

const getStatus = asyncHandler(async (req, res) => {
  const status = await trackingService.getMyStatus(req.user.id);
  return sendSuccess(res, { message: 'Tracking status fetched', data: status });
});

const recordConsent = asyncHandler(async (req, res) => {
  const consent = await trackingService.recordConsent({
    userId: req.user.id,
    version: req.body.version,
    accepted: req.body.accepted,
    deviceInfo: req.body.deviceInfo || '',
  });
  return sendSuccess(res, { message: 'Tracking consent updated', data: { consent } });
});

const startDuty = asyncHandler(async (req, res) => {
  const session = await trackingService.startDuty(req.user.id);
  return sendSuccess(res, { message: 'Duty session started', data: { session } });
});

const stopDuty = asyncHandler(async (req, res) => {
  const result = await trackingService.stopDuty(req.user.id);
  return sendSuccess(res, { message: 'Duty session stopped', data: result });
});

const ingestPoints = asyncHandler(async (req, res) => {
  const result = await trackingService.ingestPoints({
    userId: req.user.id,
    points: req.body.points,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Location points processed', data: result });
});

const reportPermission = asyncHandler(async (req, res) => {
  const result = await trackingService.reportPermissionStatus({
    userId: req.user.id,
    permissionStatus: req.body.permissionStatus,
  });
  return sendSuccess(res, { message: 'Permission status updated', data: result });
});

const getHistory = asyncHandler(async (req, res) => {
  const history = await trackingService.getEmployeeHistoryPoints({
    userId: req.user.id,
    dateStr: req.query.date,
  });
  return sendSuccess(res, { message: 'Location history fetched', data: history });
});

module.exports = {
  getStatus,
  recordConsent,
  startDuty,
  stopDuty,
  ingestPoints,
  reportPermission,
  getHistory,
};
