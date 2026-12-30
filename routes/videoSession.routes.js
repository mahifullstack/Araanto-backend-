const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  instantSessionSchema,
  scheduleSessionSchema,
  inviteSessionSchema,
  cancelSessionSchema,
  updateStatusSchema,
  linkWebhookSchema,
} = require('../utils/validations/video.validation');
const videoController = require('../controllers/videoSession.controller');

const router = express.Router();

// Customer endpoints
router.get('/config', authenticate, authorize(ROLES.CUSTOMER), videoController.getConfig);
router.get('/slots', authenticate, authorize(ROLES.CUSTOMER), videoController.getSlots);
router.post(
  '/sessions/instant',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(instantSessionSchema),
  videoController.createInstant
);
router.post(
  '/sessions/schedule',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(scheduleSessionSchema),
  videoController.createScheduled
);
router.get('/sessions/mine', authenticate, authorize(ROLES.CUSTOMER), videoController.listMine);
router.post(
  '/sessions/:id/cancel',
  authenticate,
  authorize(ROLES.CUSTOMER, ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validateObjectIdParam('id'),
  validate(cancelSessionSchema),
  videoController.cancel
);

// Staff endpoints
router.post(
  '/sessions/invite',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER),
  requirePermission(PERMISSIONS.VIDEO_INVITE),
  validate(inviteSessionSchema),
  videoController.createInvite
);
router.get(
  '/sessions',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER),
  requirePermission(PERMISSIONS.VIDEO_VIEW),
  videoController.listStaff
);
router.patch(
  '/sessions/:id/status',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.VIDEO_MANAGE),
  validateObjectIdParam('id'),
  validate(updateStatusSchema),
  videoController.updateStatus
);
router.post(
  '/sessions/:id/provider-cancel-confirmed',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.VIDEO_MANAGE),
  validateObjectIdParam('id'),
  videoController.confirmProviderCancel
);
router.get(
  '/webhook-events',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.VIDEO_MANAGE),
  videoController.listUnmatchedWebhooks
);
router.post(
  '/webhook-events/:id/link',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.VIDEO_MANAGE),
  validateObjectIdParam('id'),
  validate(linkWebhookSchema),
  videoController.linkWebhook
);

// Shared single-session get (after static /sessions/mine, /sessions/instant, etc.)
router.get(
  '/sessions/:id',
  authenticate,
  authorize(ROLES.CUSTOMER, ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER),
  validateObjectIdParam('id'),
  videoController.getById
);

module.exports = router;
