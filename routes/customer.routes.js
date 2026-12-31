const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerTypeSchema,
  updateCustomerMobileSchema,
  updateCustomerStatusSchema,
  listCustomersQuerySchema,
  customerHistoryQuerySchema,
} = require('../utils/validations/customer.validation');
const { uploadCustomerPhoto } = require('../middlewares/upload');
const customerController = require('../controllers/customer.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', uploadCustomerPhoto, validate(createCustomerSchema), customerController.createCustomer);
router.get('/', validate(listCustomersQuerySchema, 'query'), customerController.listCustomers);
router.get('/summary', customerController.getSummary);
router.get('/:id', validateObjectIdParam('id'), customerController.getCustomerById);
router.put(
  '/:id',
  validateObjectIdParam('id'),
  uploadCustomerPhoto,
  validate(updateCustomerSchema),
  customerController.updateCustomer
);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  uploadCustomerPhoto,
  validate(updateCustomerSchema),
  customerController.updateCustomer
);
router.patch(
  '/:id/type',
  requirePermission(PERMISSIONS.CUSTOMER_MANAGE),
  validateObjectIdParam('id'),
  validate(updateCustomerTypeSchema),
  customerController.updateType
);
router.patch(
  '/:id/mobile',
  requirePermission(PERMISSIONS.CUSTOMER_MANAGE),
  validateObjectIdParam('id'),
  validate(updateCustomerMobileSchema),
  customerController.updateMobile
);
router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.CUSTOMER_MANAGE),
  validateObjectIdParam('id'),
  validate(updateCustomerStatusSchema),
  customerController.updateStatus
);
router.get(
  '/:id/history',
  validateObjectIdParam('id'),
  validate(customerHistoryQuerySchema, 'query'),
  customerController.getHistory
);

module.exports = router;
