const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createRepairCategorySchema,
  updateRepairCategorySchema,
  createRepairLocationSchema,
  updateRepairLocationSchema,
} = require('../utils/validations/repair.validation');
const repairMasterController = require('../controllers/repairMaster.controller');

const categoryRouter = express.Router();
categoryRouter.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));
categoryRouter.get('/', requirePermission(PERMISSIONS.REPAIR_VIEW), repairMasterController.listCategories);
categoryRouter.post(
  '/',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validate(createRepairCategorySchema),
  repairMasterController.createCategory
);
categoryRouter.patch(
  '/:id',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(updateRepairCategorySchema),
  repairMasterController.updateCategory
);

const locationRouter = express.Router();
locationRouter.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));
locationRouter.get('/', requirePermission(PERMISSIONS.REPAIR_VIEW), repairMasterController.listLocations);
locationRouter.post(
  '/',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validate(createRepairLocationSchema),
  repairMasterController.createLocation
);
locationRouter.patch(
  '/:id',
  requirePermission(PERMISSIONS.REPAIR_MANAGE),
  validateObjectIdParam('id'),
  validate(updateRepairLocationSchema),
  repairMasterController.updateLocation
);

module.exports = {
  repairCategoryRoutes: categoryRouter,
  repairLocationRoutes: locationRouter,
};
