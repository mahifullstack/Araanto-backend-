const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createOfficeLocationSchema,
  updateOfficeLocationSchema,
} = require('../utils/validations/attendance.validation');
const officeLocationController = require('../controllers/officeLocation.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get('/', requirePermission(PERMISSIONS.ATTENDANCE_VIEW), officeLocationController.listOffices);
router.post(
  '/',
  requirePermission(PERMISSIONS.ATTENDANCE_APPROVE),
  validate(createOfficeLocationSchema),
  officeLocationController.createOffice
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.ATTENDANCE_APPROVE),
  validateObjectIdParam('id'),
  validate(updateOfficeLocationSchema),
  officeLocationController.updateOffice
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.ATTENDANCE_APPROVE),
  validateObjectIdParam('id'),
  officeLocationController.deactivateOffice
);

module.exports = router;
