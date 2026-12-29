const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createPaymentSchema,
  allocatePaymentSchema,
  reversePaymentSchema,
} = require('../utils/validations/payment.validation');
const paymentController = require('../controllers/payment.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.post('/', requirePermission(PERMISSIONS.FINANCE_MANAGE), validate(createPaymentSchema), paymentController.recordPayment);
router.get('/', requirePermission(PERMISSIONS.FINANCE_VIEW), paymentController.listPayments);
router.get('/:id', requirePermission(PERMISSIONS.FINANCE_VIEW), validateObjectIdParam('id'), paymentController.getPaymentById);
router.post('/:id/allocate', requirePermission(PERMISSIONS.FINANCE_MANAGE), validateObjectIdParam('id'), validate(allocatePaymentSchema), paymentController.allocateAdvance);
router.post('/:id/reverse', requirePermission(PERMISSIONS.FINANCE_CANCEL), validateObjectIdParam('id'), validate(reversePaymentSchema), paymentController.reversePayment);

module.exports = router;
