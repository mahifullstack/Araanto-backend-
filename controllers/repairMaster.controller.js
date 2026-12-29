const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const repairService = require('../services/repair.service');

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await repairService.listCategories();
  return sendSuccess(res, { message: 'Repair categories fetched', data: { categories } });
});
const createCategory = asyncHandler(async (req, res) => {
  const category = await repairService.createCategory(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Repair category created', data: { category } });
});
const updateCategory = asyncHandler(async (req, res) => {
  const category = await repairService.updateCategory(req.params.id, req.body);
  return sendSuccess(res, { message: 'Repair category updated', data: { category } });
});

const listLocations = asyncHandler(async (_req, res) => {
  const locations = await repairService.listLocations();
  return sendSuccess(res, { message: 'Repair locations fetched', data: { locations } });
});
const createLocation = asyncHandler(async (req, res) => {
  const location = await repairService.createLocation(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Repair location created', data: { location } });
});
const updateLocation = asyncHandler(async (req, res) => {
  const location = await repairService.updateLocation(req.params.id, req.body);
  return sendSuccess(res, { message: 'Repair location updated', data: { location } });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listLocations,
  createLocation,
  updateLocation,
};
