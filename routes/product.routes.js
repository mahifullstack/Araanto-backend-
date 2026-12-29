const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { uploadProductImages } = require('../middlewares/upload');
const {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  listProductsQuerySchema,
  updateImageMetaSchema,
} = require('../utils/validations/product.validation');
const productController = require('../controllers/product.controller');

const router = express.Router();

router.use(authenticate, requirePermission(PERMISSIONS.CATALOG_MANAGE));

router.post('/', validate(createProductSchema), productController.createProduct);
router.get('/', validate(listProductsQuerySchema, 'query'), productController.listProducts);
router.get('/:id', validateObjectIdParam('id'), productController.getProductById);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateProductSchema),
  productController.updateProduct
);
router.patch(
  '/:id/status',
  validateObjectIdParam('id'),
  validate(updateProductStatusSchema),
  productController.updateProductStatus
);
router.post(
  '/:id/images',
  validateObjectIdParam('id'),
  uploadProductImages,
  productController.uploadImages
);
router.patch(
  '/:id/images/:imageId',
  validateObjectIdParam('id'),
  validateObjectIdParam('imageId'),
  validate(updateImageMetaSchema),
  productController.updateImage
);
router.delete(
  '/:id/images/:imageId',
  validateObjectIdParam('id'),
  validateObjectIdParam('imageId'),
  productController.deleteImage
);

module.exports = router;
