const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const serviceCategoryService = require('../services/serviceCategory.service');

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await serviceCategoryService.listServiceCategories();
  return sendSuccess(res, {
    message: 'Service categories fetched successfully',
    data: { categories },
  });
});

const createCategory = asyncHandler(async (req, res) => {
  const category = await serviceCategoryService.createServiceCategory(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Service category created successfully',
    data: { category },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await serviceCategoryService.updateServiceCategory(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Service category updated successfully',
    data: { category },
  });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
};
