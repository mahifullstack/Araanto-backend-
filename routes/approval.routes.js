const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createApprovalSchema,
  approveSchema,
  rejectSchema,
  completeReminderSchema,
} = require('../utils/validations/approval.validation');
const approvalCtrl = require('../controllers/approval.controller');
const myReminderCtrl = require('../controllers/myReminder.controller');

const approveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const approvalRoutes = express.Router();
approvalRoutes.post(
  '/',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.APPROVAL_REQUEST),
  validate(createApprovalSchema),
  approvalCtrl.createRequest
);
approvalRoutes.get(
  '/',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  approvalCtrl.listRequests
);
approvalRoutes.get(
  '/:id',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateObjectIdParam('id'),
  approvalCtrl.getById
);
approvalRoutes.post(
  '/:id/cancel',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateObjectIdParam('id'),
  approvalCtrl.cancel
);
approvalRoutes.post(
  '/:id/approve',
  approveLimiter,
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  validateObjectIdParam('id'),
  validate(approveSchema),
  approvalCtrl.approve
);
approvalRoutes.post(
  '/:id/reject',
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  validateObjectIdParam('id'),
  validate(rejectSchema),
  approvalCtrl.reject
);
approvalRoutes.post(
  '/:id/retry',
  authenticate,
  authorize(ROLES.SUPER_ADMIN),
  validateObjectIdParam('id'),
  approvalCtrl.retry
);

const meReminderRoutes = express.Router();
const staffRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER, ROLES.ACCOUNTANT];
meReminderRoutes.get('/reminders', authenticate, authorize(...staffRoles), myReminderCtrl.listMyReminders);
meReminderRoutes.get('/reminders/counts', authenticate, authorize(...staffRoles), myReminderCtrl.getMyReminderCounts);
meReminderRoutes.patch(
  '/reminders/:assignmentId/complete',
  authenticate,
  authorize(...staffRoles),
  validateObjectIdParam('assignmentId'),
  validate(completeReminderSchema),
  myReminderCtrl.completeMyReminder
);

module.exports = { approvalRoutes, meReminderRoutes };
