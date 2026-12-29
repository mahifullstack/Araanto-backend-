const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const productService = require('../services/product.service');

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product created successfully',
    data: { product },
  });
});

const listProducts = asyncHandler(async (req, res) => {
  const result = await productService.listProducts({ query: req.query });

  return sendSuccess(res, {
    message: 'Products fetched successfully',
    data: { products: result.products },
    meta: result.meta,
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.params.id);

  return sendSuccess(res, {
    message: 'Product fetched successfully',
    data: { product },
  });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });

  return sendSuccess(res, {
    message: 'Product updated successfully',
    data: { product },
  });
});

const updateProductStatus = asyncHandler(async (req, res) => {
  const product = await productService.updateProductStatus({
    actor: req.user,
    id: req.params.id,
    status: req.body.status,
  });

  return sendSuccess(res, {
    message: 'Product status updated',
    data: { product },
  });
});

const uploadImages = asyncHandler(async (req, res) => {
  const product = await productService.addProductImages({
    actor: req.user,
    id: req.params.id,
    files: req.files,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product images uploaded successfully',
    data: { product },
  });
});

const updateImage = asyncHandler(async (req, res) => {
  const product = await productService.updateProductImage({
    actor: req.user,
    id: req.params.id,
    imageId: req.params.imageId,
    payload: req.body,
  });

  return sendSuccess(res, {
    message: 'Product image updated successfully',
    data: { product },
  });
});

const deleteImage = asyncHandler(async (req, res) => {
  const product = await productService.deleteProductImage({
    actor: req.user,
    id: req.params.id,
    imageId: req.params.imageId,
  });

  return sendSuccess(res, {
    message: 'Product image deleted successfully',
    data: { product },
  });
});

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  updateProductStatus,
  uploadImages,
  updateImage,
  deleteImage,
};
