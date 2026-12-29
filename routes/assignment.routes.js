const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  listAssignmentsQuerySchema,
  decideReassignmentSchema,
} = require('../utils/validations/assignment.validation');
const assignmentController = require('../controllers/assignment.controller');

const router = express.Router();

const assignmentGuard = [
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
];

router.get(
  '/assignments',
  ...assignmentGuard,
  validate(listAssignmentsQuerySchema, 'query'),
  assignmentController.listAssignments
);
router.get(
  '/reassignment-requests',
  ...assignmentGuard,
  assignmentController.listReassignmentRequests
);
router.patch(
  '/reassignment-requests/:requestId',
  ...assignmentGuard,
  validateObjectIdParam('requestId'),
  validate(decideReassignmentSchema),
  assignmentController.decideReassignmentRequest
);

module.exports = router;
