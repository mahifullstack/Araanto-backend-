const express = require('express');
const multer = require('multer');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createAssetSchema,
  updateAssetSchema,
  updateAssetStatusSchema,
  listAssetsQuerySchema,
  assetHistoryQuerySchema,
  updateFileVisibilitySchema,
} = require('../utils/validations/asset.validation');
const assetController = require('../controllers/asset.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.ASSET_FILE_MAX_MB * 1024 * 1024 },
});

const router = express.Router();

// Public signed URL endpoint (HMAC verified)
router.get('/files/:id/:fileId', assetController.serveSignedFile);

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.post(
  '/',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validate(createAssetSchema),
  assetController.createAsset
);
router.get(
  '/',
  requirePermission(PERMISSIONS.ASSET_VIEW),
  validate(listAssetsQuerySchema, 'query'),
  assetController.listAssets
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.ASSET_VIEW),
  validateObjectIdParam('id'),
  assetController.getAssetById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(updateAssetSchema),
  assetController.updateAsset
);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(updateAssetStatusSchema),
  assetController.updateAssetStatus
);
router.post(
  '/:id/files',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  upload.single('file'),
  assetController.uploadFile
);
router.patch(
  '/:id/files/:fileId',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(updateFileVisibilitySchema),
  assetController.updateFileVisibility
);
router.delete(
  '/:id/files/:fileId',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  assetController.deleteFile
);
router.get(
  '/:id/files/:fileId/url',
  requirePermission(PERMISSIONS.ASSET_VIEW),
  validateObjectIdParam('id'),
  assetController.getFileUrl
);
router.get(
  '/:id/history',
  requirePermission(PERMISSIONS.ASSET_VIEW),
  validateObjectIdParam('id'),
  validate(assetHistoryQuerySchema, 'query'),
  assetController.getHistory
);

module.exports = router;
