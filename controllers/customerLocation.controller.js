const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const locationService = require('../services/location.service');

const listLocations = asyncHandler(async (req, res) => {
  await locationService.assertStaffCustomerScope({
    actor: req.user,
    customerId: req.params.customerId,
  });
  const locations = await locationService.listSavedLocations(req.params.customerId);
  return sendSuccess(res, {
    message: 'Customer locations fetched successfully',
    data: { locations },
  });
});

const createLocation = asyncHandler(async (req, res) => {
  await locationService.assertStaffCustomerScope({
    actor: req.user,
    customerId: req.params.customerId,
  });
  const result = await locationService.createSavedLocation({
    customerId: req.params.customerId,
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
  await locationService.assertStaffCustomerScope({
    actor: req.user,
    customerId: req.params.customerId,
    requireManage: true,
  });
  const location = await locationService.updateSavedLocation({
    customerId: req.params.customerId,
    locationId: req.params.id,
    actorId: req.user.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Location updated successfully',
    data: { location },
  });
});

const deleteLocation = asyncHandler(async (req, res) => {
  await locationService.assertStaffCustomerScope({
    actor: req.user,
    customerId: req.params.customerId,
    requireManage: true,
  });
  await locationService.deleteSavedLocation({
    customerId: req.params.customerId,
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
  deleteLocation,
};
