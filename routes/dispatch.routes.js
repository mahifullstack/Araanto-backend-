const express = require('express');
const multer = require('multer');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createDispatchSchema,
  updateDispatchSchema,
  deliverDispatchSchema,
  reasonSchema,
  listDispatchesQuerySchema,
} = require('../utils/validations/dispatch.validation');
const dispatchController = require('../controllers/dispatch.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.DISPATCH_FILE_MAX_MB * 1024 * 1024 },
});

const router = express.Router();

// Public HMAC-signed delivery proof stream
router.get('/files/:id/:fileId', dispatchController.serveSignedFile);

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post(
  '/',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validate(createDispatchSchema),
  dispatchController.createDispatch
);
router.get(
  '/',
  requirePermission(PERMISSIONS.DISPATCH_VIEW),
  validate(listDispatchesQuerySchema, 'query'),
  dispatchController.listDispatches
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.DISPATCH_VIEW),
  validateObjectIdParam('id'),
  dispatchController.getDispatchById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  validate(updateDispatchSchema),
  dispatchController.updateDispatch
);
router.post(
  '/:id/dispatch',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  dispatchController.executeDispatch
);
router.post(
  '/:id/deliver',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  validate(deliverDispatchSchema),
  dispatchController.markDelivered
);
router.post(
  '/:id/return',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  validate(reasonSchema),
  dispatchController.markReturned
);
router.post(
  '/:id/cancel',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  validate(reasonSchema),
  dispatchController.cancelDispatch
);
router.post(
  '/:id/files',
  requirePermission(PERMISSIONS.DISPATCH_MANAGE),
  validateObjectIdParam('id'),
  upload.single('file'),
  dispatchController.uploadFile
);
router.get(
  '/:id/files/:fileId/url',
  requirePermission(PERMISSIONS.DISPATCH_VIEW),
  validateObjectIdParam('id'),
  dispatchController.getFileUrl
);

module.exports = router;
