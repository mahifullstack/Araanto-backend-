const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const locationService = require('../services/location.service');

const listLocations = asyncHandler(async (req, res) => {
  const locations = await locationService.listSavedLocations(req.user.id);
  return sendSuccess(res, {
    message: 'Locations fetched successfully',
    data: { locations },
  });
});

const createLocation = asyncHandler(async (req, res) => {
  const result = await locationService.createSavedLocation({
    customerId: req.user.id,
    actorId: req.user.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate ? 'Existing matching location returned' : 'Location saved successfully',
    data: { location: result.location },
  });
});

const updateLocation = asyncHandler(async (req, res) => {
  const location = await locationService.updateSavedLocation({
    customerId: req.user.id,
    locationId: req.params.id,
    actorId: req.user.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Location updated successfully',
    data: { location },
  });
});

const setDefault = asyncHandler(async (req, res) => {
  const location = await locationService.setDefaultLocation({
    customerId: req.user.id,
    locationId: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    message: 'Default location updated',
    data: { location },
  });
});

const deleteLocation = asyncHandler(async (req, res) => {
  await locationService.deleteSavedLocation({
    customerId: req.user.id,
    locationId: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    message: 'Location deleted successfully',
    data: null,
  });
});

module.exports = {
  listLocations,
  createLocation,
  updateLocation,
  setDefault,
  deleteLocation,
};
