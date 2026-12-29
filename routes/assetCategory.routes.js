const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createAssetCategorySchema,
  updateAssetCategorySchema,
} = require('../utils/validations/asset.validation');
const assetCategoryController = require('../controllers/assetCategory.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get('/', requirePermission(PERMISSIONS.ASSET_VIEW), assetCategoryController.listCategories);
router.post(
  '/',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validate(createAssetCategorySchema),
  assetCategoryController.createCategory
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(updateAssetCategorySchema),
  assetCategoryController.updateCategory
);

module.exports = router;
