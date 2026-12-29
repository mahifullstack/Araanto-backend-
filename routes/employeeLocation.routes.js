const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  listEmployeeLocationsQuerySchema,
  historyQuerySchema,
} = require('../utils/validations/tracking.validation');
const employeeLocationController = require('../controllers/employeeLocation.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get(
  '/',
  requirePermission(PERMISSIONS.LOCATION_VIEW),
  validate(listEmployeeLocationsQuerySchema, 'query'),
  employeeLocationController.listEmployeeLocations
);
router.get(
  '/:userId',
  requirePermission(PERMISSIONS.LOCATION_VIEW),
  validateObjectIdParam('userId'),
  employeeLocationController.getEmployeeLocation
);
router.get(
  '/:userId/history',
  requirePermission(PERMISSIONS.LOCATION_HISTORY),
  validateObjectIdParam('userId'),
  validate(historyQuerySchema, 'query'),
  employeeLocationController.getEmployeeHistory
);

module.exports = router;
