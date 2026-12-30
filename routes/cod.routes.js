const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createCodSchema,
  cancelCodSchema,
  approveCodSchema,
  rejectCodSchema,
  collectCodSchema,
} = require('../utils/validations/onlinePayment.validation');
const codController = require('../controllers/cod.controller');

const myCodRoutes = express.Router();
myCodRoutes.use(authenticate, authorize(ROLES.CUSTOMER));
myCodRoutes.post('/', validate(createCodSchema), codController.createMyCod);
myCodRoutes.get('/', codController.listMyCod);
myCodRoutes.post('/:id/cancel', validateObjectIdParam('id'), validate(cancelCodSchema), codController.cancelMyCod);

const staffCodRoutes = express.Router();
staffCodRoutes.get(
  '/',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.ENGINEER, ROLES.SALES),
  codController.listStaffCod
);
staffCodRoutes.post(
  '/:id/approve',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.COD_MANAGE),
  validateObjectIdParam('id'),
  validate(approveCodSchema),
  codController.approveCod
);
staffCodRoutes.post(
  '/:id/reject',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.COD_MANAGE),
  validateObjectIdParam('id'),
  validate(rejectCodSchema),
  codController.rejectCod
);
staffCodRoutes.post(
  '/:id/collect',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ENGINEER, ROLES.SALES),
  requirePermission(PERMISSIONS.COD_COLLECT),
  validateObjectIdParam('id'),
  validate(collectCodSchema),
  codController.collectCod
);
staffCodRoutes.post(
  '/:id/confirm',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.COD_MANAGE),
  validateObjectIdParam('id'),
  codController.confirmCod
);

module.exports = { myCodRoutes, staffCodRoutes };
