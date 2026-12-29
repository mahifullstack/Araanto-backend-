const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  adminCloseSchema,
  reopenSchema,
  closureControlSchema,
  pendingClosureQuerySchema,
} = require('../utils/validations/closure.validation');
const closureController = require('../controllers/closure.controller');
const assetController = require('../controllers/asset.controller');
const { linkAssetSchema, unlinkAssetSchema } = require('../utils/validations/asset.validation');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get(
  '/pending-closure',
  requirePermission(PERMISSIONS.TICKET_CLOSE),
  validate(pendingClosureQuerySchema, 'query'),
  closureController.listPendingClosure
);
router.post(
  '/:id/close',
  requirePermission(PERMISSIONS.TICKET_CLOSE),
  validateObjectIdParam('id'),
  validate(adminCloseSchema),
  closureController.closeByAdmin
);
router.post(
  '/:id/reopen',
  requirePermission(PERMISSIONS.TICKET_CLOSE),
  validateObjectIdParam('id'),
  validate(reopenSchema),
  closureController.reopenByAdmin
);
router.patch(
  '/:id/closure-control',
  requirePermission(PERMISSIONS.TICKET_CLOSE),
  validateObjectIdParam('id'),
  validate(closureControlSchema),
  closureController.updateClosureControl
);
router.get(
  '/:id/closure-history',
  requirePermission(PERMISSIONS.TICKET_CLOSE),
  validateObjectIdParam('id'),
  closureController.getClosureHistory
);
router.put(
  '/:id/asset',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(linkAssetSchema),
  assetController.linkAssetToTicket
);
router.delete(
  '/:id/asset',
  requirePermission(PERMISSIONS.ASSET_MANAGE),
  validateObjectIdParam('id'),
  validate(unlinkAssetSchema),
  assetController.unlinkAssetFromTicket
);

module.exports = router;
