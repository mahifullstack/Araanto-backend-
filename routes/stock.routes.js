const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  openingStockSchema,
  inwardStockSchema,
  outwardStockSchema,
  transferStockSchema,
  adjustmentStockSchema,
  reverseMovementSchema,
} = require('../utils/validations/inventory.validation');
const stockController = require('../controllers/stock.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post('/opening', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(openingStockSchema), stockController.postOpening);
router.post('/inward', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(inwardStockSchema), stockController.postInward);
router.post('/outward', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(outwardStockSchema), stockController.postOutward);
router.post('/transfers', requirePermission(PERMISSIONS.INVENTORY_MANAGE), validate(transferStockSchema), stockController.postTransfer);
router.post('/adjustments', requirePermission(PERMISSIONS.INVENTORY_ADJUST), validate(adjustmentStockSchema), stockController.postAdjustment);
router.post('/movements/:id/reverse', requirePermission(PERMISSIONS.INVENTORY_ADJUST), validateObjectIdParam('id'), validate(reverseMovementSchema), stockController.reverseMovement);
router.get('/balances', requirePermission(PERMISSIONS.INVENTORY_VIEW), stockController.listBalances);
router.get('/movements', requirePermission(PERMISSIONS.INVENTORY_VIEW), stockController.listMovements);
router.get('/alerts', requirePermission(PERMISSIONS.INVENTORY_VIEW), stockController.getAlerts);

module.exports = router;
