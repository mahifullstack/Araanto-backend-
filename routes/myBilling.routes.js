const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const myBillingController = require('../controllers/myBilling.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/invoices', myBillingController.listMyInvoices);
router.get('/invoices/:id', validateObjectIdParam('id'), myBillingController.getMyInvoiceById);
router.get('/balance', myBillingController.getMyBalance);

module.exports = router;
