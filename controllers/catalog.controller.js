const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const catalogService = require('../services/catalog.service');

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await catalogService.listPublicCategories();
  return sendSuccess(res, {
    message: 'Categories fetched successfully',
    data: { categories },
  });
});

const listProducts = asyncHandler(async (req, res) => {
  const result = await catalogService.listPublicProducts({ query: req.query });
  return sendSuccess(res, {
    message: 'Products fetched successfully',
    data: { products: result.products },
    meta: result.meta,
  });
});

const getProductBySlug = asyncHandler(async (req, res) => {
  const product = await catalogService.getPublicProductBySlug(req.params.slug);
  return sendSuccess(res, {
    message: 'Product fetched successfully',
    data: { product },
  });
});

module.exports = {
  listCategories,
  listProducts,
  getProductBySlug,
};
