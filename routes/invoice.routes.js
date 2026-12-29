const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createInvoiceSchema,
  updateInvoiceSchema,
  cancelInvoiceSchema,
  releaseInvoiceSchema,
  createCreditNoteSchema,
  listInvoicesQuerySchema,
} = require('../utils/validations/invoice.validation');
const invoiceController = require('../controllers/invoice.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post('/', requirePermission(PERMISSIONS.FINANCE_MANAGE), validate(createInvoiceSchema), invoiceController.createDraft);
router.get('/', requirePermission(PERMISSIONS.FINANCE_VIEW), validate(listInvoicesQuerySchema, 'query'), invoiceController.listInvoices);
router.get('/:id', requirePermission(PERMISSIONS.FINANCE_VIEW), validateObjectIdParam('id'), invoiceController.getInvoiceById);
router.patch('/:id', requirePermission(PERMISSIONS.FINANCE_MANAGE), validateObjectIdParam('id'), validate(updateInvoiceSchema), invoiceController.updateDraft);
router.post('/:id/issue', requirePermission(PERMISSIONS.FINANCE_MANAGE), validateObjectIdParam('id'), invoiceController.issueInvoice);
router.post('/:id/cancel', requirePermission(PERMISSIONS.FINANCE_CANCEL), validateObjectIdParam('id'), validate(cancelInvoiceSchema), invoiceController.cancelInvoice);
router.patch('/:id/release', requirePermission(PERMISSIONS.FINANCE_MANAGE), validateObjectIdParam('id'), validate(releaseInvoiceSchema), invoiceController.setRelease);
router.post('/:id/credit-notes', requirePermission(PERMISSIONS.FINANCE_MANAGE), validateObjectIdParam('id'), validate(createCreditNoteSchema), invoiceController.issueCreditNote);

module.exports = router;