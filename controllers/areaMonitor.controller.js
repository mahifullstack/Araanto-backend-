const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const areaMonitorService = require('../services/areaMonitor.service');
const distanceService = require('../services/distance.service');

const getAreaMonitor = asyncHandler(async (_req, res) => {
  const items = await areaMonitorService.getAreaMonitor();
  return sendSuccess(res, { message: 'Area monitor fetched', data: { items } });
});

const getAreaDetail = asyncHandler(async (req, res) => {
  const item = await areaMonitorService.getAreaDetail(req.params.geofenceId);
  if (!item) throw new AppError('Area geofence not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Area monitor detail fetched', data: item });
});

const getSuggestions = asyncHandler(async (_req, res) => {
  const items = await areaMonitorService.getSuggestions();
  return sendSuccess(res, { message: 'Area suggestions fetched', data: { items } });
});

const getPermissionOverview = asyncHandler(async (_req, res) => {
  const items = await areaMonitorService.getPermissionOverview();
  return sendSuccess(res, { message: 'Location permission statuses fetched', data: { items } });
});

const getEngineerDistancesForComplaint = asyncHandler(async (req, res) => {
  const data = await distanceService.getEngineerDistancesForComplaint(req.params.id);
  if (!data) throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Engineer distances fetched', data });
});

const getJobDistance = asyncHandler(async (req, res) => {
  const data = await distanceService.getJobDistanceForEngineer(req.params.id, req.user.id);
  if (!data) throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Job distance fetched', data });
});

const getNearbyJobs = asyncHandler(async (req, res) => {
  const items = await distanceService.getNearbyJobsForEngineer(req.user.id);
  return sendSuccess(res, { message: 'Nearby jobs fetched', data: { items } });
});

module.exports = {
  getAreaMonitor,
  getAreaDetail,
  getSuggestions,
  getPermissionOverview,
  getEngineerDistancesForComplaint,
  getJobDistance,
  getNearbyJobs,
};
