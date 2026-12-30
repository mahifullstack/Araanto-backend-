const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { approvalDecisionSchema } = require('../utils/validations/attendance.validation');
const attendanceController = require('../controllers/attendance.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN));

router.get('/', requirePermission(PERMISSIONS.ATTENDANCE_VIEW), attendanceController.listSessions);
router.get(
  '/presence',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  attendanceController.getLivePresence
);
router.get(
  '/pending-approvals',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  attendanceController.listPendingApprovals
);
router.get(
  '/export',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  attendanceController.exportCsv
);
router.get(
  '/users/:userId/summary',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  validateObjectIdParam('userId'),
  attendanceController.getUserSummary
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.ATTENDANCE_VIEW),
  validateObjectIdParam('id'),
  attendanceController.getSessionById
);
router.post(
  '/:id/approve',
  requirePermission(PERMISSIONS.ATTENDANCE_APPROVE),
  validateObjectIdParam('id'),
  validate(approvalDecisionSchema),
  attendanceController.approvePunch
);

module.exports = router;
