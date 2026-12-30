const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const geofenceService = require('../services/geofence.service');

const listGeofences = asyncHandler(async (req, res) => {
  const items = await geofenceService.listGeofences(req.query);
  return sendSuccess(res, { message: 'Geofences fetched', data: { items } });
});

const createGeofence = asyncHandler(async (req, res) => {
  const geofence = await geofenceService.createGeofence({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Geofence created', data: { geofence } });
});

const updateGeofence = asyncHandler(async (req, res) => {
  const geofence = await geofenceService.updateGeofence({
    id: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Geofence updated', data: { geofence } });
});

const listEvents = asyncHandler(async (req, res) => {
  const { items, meta } = await geofenceService.listEvents(req.query);
  return sendSuccess(res, { message: 'Geofence events fetched', data: { items }, meta });
});

const listMyGeofences = asyncHandler(async (req, res) => {
  const items = await geofenceService.listMyGeofences(req.user.id);
  return sendSuccess(res, { message: 'My geofences fetched', data: { items } });
});

const acknowledgeGeofence = asyncHandler(async (req, res) => {
  const geofence = await geofenceService.acknowledgeGeofence({
    geofenceId: req.params.id,
    userId: req.user.id,
  });
  return sendSuccess(res, { message: 'Geofence acknowledged', data: { geofence } });
});

const listMyEvents = asyncHandler(async (req, res) => {
  const { items, meta } = await geofenceService.listEvents({
    ...req.query,
    userId: req.user.id,
  });
  return sendSuccess(res, { message: 'My geofence events fetched', data: { items }, meta });
});

module.exports = {
  listGeofences,
  createGeofence,
  updateGeofence,
  listEvents,
  listMyGeofences,
  acknowledgeGeofence,
  listMyEvents,
};
