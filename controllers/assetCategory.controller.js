const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const assetService = require('../services/asset.service');

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await assetService.listCategories();
  return sendSuccess(res, {
    message: 'Asset categories fetched',
    data: { categories },
  });
});

const createCategory = asyncHandler(async (req, res) => {
  const category = await assetService.createCategory(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Asset category created',
    data: { category },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await assetService.updateCategory(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Asset category updated',
    data: { category },
  });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
};
