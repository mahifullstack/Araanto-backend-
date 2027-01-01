const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const userController = require('../controllers/user.controller');
const {
  createUserSchema,
  listUsersQuerySchema,
  updateStatusSchema,
  updatePermissionsSchema,
  updateLoginMethodSchema,
  updateRoleSchema,
  adminResetPasswordSchema,
  validateObjectIdParam,
} = require('../utils/validations/user.validation');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.USERS_MANAGE)
);

router.post('/', validate(createUserSchema), userController.createUser);
router.get('/', validate(listUsersQuerySchema, 'query'), userController.listUsers);
router.get('/:id', validateObjectIdParam('id'), userController.getUserById);
router.patch(
  '/:id/status',
  validateObjectIdParam('id'),
  validate(updateStatusSchema),
  userController.updateStatus
);
router.patch(
  '/:id/permissions',
  validateObjectIdParam('id'),
  validate(updatePermissionsSchema),
  userController.updatePermissions
);
router.patch(
  '/:id/role',
  authorize(ROLES.SUPER_ADMIN),
  validateObjectIdParam('id'),
  validate(updateRoleSchema),
  userController.updateRole
);
router.patch(
  '/:id/login-method',
  validateObjectIdParam('id'),
  validate(updateLoginMethodSchema),
  userController.updateLoginMethod
);
router.post(
  '/:id/reset-password',
  validateObjectIdParam('id'),
  validate(adminResetPasswordSchema),
  userController.resetPassword
);

module.exports = router;
