const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createMasterSchema,
  updateMasterSchema,
  statusMasterSchema,
  upsertCategoryMappingSchema,
} = require('../utils/validations/masterData.validation');
const masterDataCtrl = require('../controllers/masterData.controller');
const mappingCtrl = require('../controllers/categoryMapping.controller');

const router = express.Router();

router.get('/lookups', authenticate, masterDataCtrl.getLookups);

router.get(
  '/master-types',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_VIEW),
  masterDataCtrl.getMasterTypes
);

router.get(
  '/master-data/:type',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_VIEW),
  masterDataCtrl.listByType
);
router.post(
  '/master-data/:type',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_MANAGE),
  validate(createMasterSchema),
  masterDataCtrl.createByType
);
router.patch(
  '/master-data/:type/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_MANAGE),
  validateObjectIdParam('id'),
  validate(updateMasterSchema),
  masterDataCtrl.updateByType
);
router.patch(
  '/master-data/:type/:id/status',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_MANAGE),
  validateObjectIdParam('id'),
  validate(statusMasterSchema),
  masterDataCtrl.setStatus
);
router.delete(
  '/master-data/:type/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_MANAGE),
  validateObjectIdParam('id'),
  masterDataCtrl.remove
);
router.get(
  '/master-data/:type/:id/usage',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_VIEW),
  validateObjectIdParam('id'),
  masterDataCtrl.getUsage
);
router.get(
  '/master-data/:type/:id/history',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_VIEW),
  validateObjectIdParam('id'),
  masterDataCtrl.getHistory
);

router.get(
  '/category-mappings/:sourceType/:categoryId',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_VIEW),
  validateObjectIdParam('categoryId'),
  mappingCtrl.getMapping
);
router.put(
  '/category-mappings/:sourceType/:categoryId',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.MASTER_MANAGE),
  validateObjectIdParam('categoryId'),
  validate(upsertCategoryMappingSchema),
  mappingCtrl.putMapping
);

module.exports = router;
