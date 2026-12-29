const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { assetHistoryQuerySchema } = require('../utils/validations/asset.validation');
const myAssetController = require('../controllers/myAsset.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', myAssetController.listMyAssets);
router.get('/:id', validateObjectIdParam('id'), myAssetController.getMyAssetById);
router.get(
  '/:id/history',
  validateObjectIdParam('id'),
  validate(assetHistoryQuerySchema, 'query'),
  myAssetController.getMyAssetHistory
);
router.get(
  '/:id/files/:fileId/url',
  validateObjectIdParam('id'),
  myAssetController.getMyAssetFileUrl
);

module.exports = router;
