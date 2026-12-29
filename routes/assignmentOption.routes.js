const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createAssignmentOptionSchema,
  updateAssignmentOptionSchema,
} = require('../utils/validations/assignment.validation');
const assignmentOptionController = require('../controllers/assignmentOption.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE)
);

router.get('/', assignmentOptionController.listOptions);
router.post('/', validate(createAssignmentOptionSchema), assignmentOptionController.createOption);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateAssignmentOptionSchema),
  assignmentOptionController.updateOption
);

module.exports = router;
