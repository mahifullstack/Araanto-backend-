const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createOrderSchema,
  verifyPaymentSchema,
  reviewPaymentSchema,
} = require('../utils/validations/onlinePayment.validation');
const onlinePaymentController = require('../controllers/onlinePayment.controller');

const myOnlinePaymentRoutes = express.Router();
myOnlinePaymentRoutes.post(
  '/orders',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(createOrderSchema),
  onlinePaymentController.createOrder
);
myOnlinePaymentRoutes.post(
  '/verify',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(verifyPaymentSchema),
  onlinePaymentController.verifyPayment
);
myOnlinePaymentRoutes.get('/', authenticate, authorize(ROLES.CUSTOMER), onlinePaymentController.listMyPayments);
myOnlinePaymentRoutes.get(
  '/:id',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validateObjectIdParam('id'),
  onlinePaymentController.getMyPaymentById
);

const staffOnlinePaymentRoutes = express.Router();
staffOnlinePaymentRoutes.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT),
  requirePermission(PERMISSIONS.PAYMENTS_ONLINE_VIEW)
);
staffOnlinePaymentRoutes.get('/', onlinePaymentController.listStaffPayments);
staffOnlinePaymentRoutes.post('/:id/recheck', validateObjectIdParam('id'), onlinePaymentController.recheckPayments);
staffOnlinePaymentRoutes.post(
  '/:id/review',
  validateObjectIdParam('id'),
  validate(reviewPaymentSchema),
  onlinePaymentController.markReviewed
);

module.exports = { myOnlinePaymentRoutes, staffOnlinePaymentRoutes };
