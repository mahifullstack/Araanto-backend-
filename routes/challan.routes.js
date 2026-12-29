const express = require('express');
const multer = require('multer');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createChallanSchema,
  updateChallanSchema,
  cancelChallanSchema,
  releaseChallanSchema,
  listChallansQuerySchema,
} = require('../utils/validations/challan.validation');
const challanController = require('../controllers/challan.controller');
const dispatchController = require('../controllers/dispatch.controller');
const reconciliationController = require('../controllers/reconciliation.controller');
const invoiceController = require('../controllers/invoice.controller');
const { challanChargeSchema } = require('../utils/validations/invoice.validation');
const {
  setMaterialHolderSchema,
  closeReconciliationSchema,
  setChallanAmountSchema,
} = require('../utils/validations/engineerChallan.validation');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.CHALLAN_FILE_MAX_MB * 1024 * 1024 },
});

const router = express.Router();

// Public HMAC-signed file stream
router.get('/files/:id/:fileId', challanController.serveSignedFile);

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post(
  '/',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validate(createChallanSchema),
  challanController.createDraft
);
router.get(
  '/',
  requirePermission(PERMISSIONS.CHALLAN_VIEW),
  validate(listChallansQuerySchema, 'query'),
  challanController.listChallans
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.CHALLAN_VIEW),
  validateObjectIdParam('id'),
  challanController.getChallanById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  validate(updateChallanSchema),
  challanController.updateDraft
);
router.post(
  '/:id/issue',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  challanController.issueChallan
);
router.post(
  '/:id/cancel',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  validate(cancelChallanSchema),
  challanController.cancelChallan
);
router.post(
  '/:id/replacement',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  challanController.createReplacement
);
router.patch(
  '/:id/release',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  validate(releaseChallanSchema),
  challanController.setRelease
);
router.get(
  '/:id/pdf',
  requirePermission(PERMISSIONS.CHALLAN_VIEW),
  validateObjectIdParam('id'),
  challanController.getChallanPdf
);
router.post(
  '/:id/files',
  requirePermission(PERMISSIONS.CHALLAN_MANAGE),
  validateObjectIdParam('id'),
  upload.single('file'),
  challanController.uploadFile
);
router.get(
  '/:id/files/:fileId/url',
  requirePermission(PERMISSIONS.CHALLAN_VIEW),
  validateObjectIdParam('id'),
  challanController.getFileUrl
);
router.get(
  '/:id/dispatch-summary',
  requirePermission(PERMISSIONS.DISPATCH_VIEW),
  validateObjectIdParam('id'),
  dispatchController.getChallanDispatchSummary
);
router.put(
  '/:id/material-holder',
  requirePermission(PERMISSIONS.RECONCILIATION_APPROVE),
  validateObjectIdParam('id'),
  validate(setMaterialHolderSchema),
  reconciliationController.setMaterialHolder
);
router.get(
  '/:id/reconciliation',
  requirePermission(PERMISSIONS.RECONCILIATION_VIEW),
  validateObjectIdParam('id'),
  reconciliationController.getChallanReconciliation
);
router.post(
  '/:id/reconciliation/close',
  requirePermission(PERMISSIONS.RECONCILIATION_APPROVE),
  validateObjectIdParam('id'),
  validate(closeReconciliationSchema),
  reconciliationController.closeWithBalance
);
router.put(
  '/:id/amount',
  requirePermission(PERMISSIONS.CHALLAN_AMOUNT),
  validateObjectIdParam('id'),
  validate(setChallanAmountSchema),
  reconciliationController.setChallanAmount
);
router.put(
  '/:id/charge',
  requirePermission(PERMISSIONS.FINANCE_MANAGE),
  validateObjectIdParam('id'),
  validate(challanChargeSchema),
  invoiceController.setChallanCharge
);

module.exports = router;
