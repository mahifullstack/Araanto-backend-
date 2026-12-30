const express = require('express');
const { env } = require('../config/env');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createRegularisationSchema,
  decideRegularisationSchema,
} = require('../utils/validations/attendance.validation');
const regularisationController = require('../controllers/regularisation.controller');

const myRegularisationRoutes = express.Router();
myRegularisationRoutes.use(authenticate, authorize(...env.attendanceRoles));
myRegularisationRoutes.post(
  '/',
  validate(createRegularisationSchema),
  regularisationController.createRequest
);
myRegularisationRoutes.get('/', regularisationController.listMyRequests);
myRegularisationRoutes.post(
  '/:id/cancel',
  validateObjectIdParam('id'),
  regularisationController.cancelMyRequest
);

const adminRegularisationRoutes = express.Router();
adminRegularisationRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));
adminRegularisationRoutes.get(
  '/',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  regularisationController.listAdminRequests
);
adminRegularisationRoutes.post(
  '/:id/decide',
  requirePermission(PERMISSIONS.ATTENDANCE_APPROVE),
  validateObjectIdParam('id'),
  validate(decideRegularisationSchema),
  regularisationController.decideRequest
);

module.exports = {
  myRegularisationRoutes,
  adminRegularisationRoutes,
};
