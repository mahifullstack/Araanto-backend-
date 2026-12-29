const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const categoryService = require('../services/category.service');

const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Category created successfully',
    data: { category },
  });
});

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listCategories();

  return sendSuccess(res, {
    message: 'Categories fetched successfully',
    data: { categories },
  });
});

const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    message: 'Category updated successfully',
    data: { category },
  });
});

module.exports = {
  createCategory,
  listCategories,
  updateCategory,
};
