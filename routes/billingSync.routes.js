const express = require('express');
const multer = require('multer');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const billingSyncController = require('../controllers/billingSync.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.BILLING_IMPORT_MAX_MB * 1024 * 1024 },
});

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.get('/status', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), billingSyncController.getStatus);
router.post('/test', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), billingSyncController.testConnection);
router.get('/templates/:entity', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), billingSyncController.getTemplate);
router.post('/import', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), upload.single('file'), billingSyncController.previewImport);
router.post('/import/:runId/confirm', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), validateObjectIdParam('runId'), billingSyncController.confirmImport);
router.get('/export', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), billingSyncController.exportData);
router.get('/runs', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), billingSyncController.listRuns);
router.get('/runs/:id/records', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), validateObjectIdParam('id'), billingSyncController.listRunRecords);
router.get('/unmatched', requirePermission(PERMISSIONS.BILLING_SYNC_VIEW), billingSyncController.listUnmatched);
router.post('/unmatched/:recordId/map', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), validateObjectIdParam('recordId'), billingSyncController.mapUnmatched);
router.post('/conflicts/:recordId/resolve', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), validateObjectIdParam('recordId'), billingSyncController.resolveConflict);
router.post('/outbox/:id/retry', requirePermission(PERMISSIONS.BILLING_SYNC_MANAGE), validateObjectIdParam('id'), billingSyncController.retryOutbox);

module.exports = router;
