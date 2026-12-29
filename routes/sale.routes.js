const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createSaleSchema,
  updateSaleSchema,
  returnSaleSchema,
  cancelSaleSchema,
  listSalesQuerySchema,
} = require('../utils/validations/sale.validation');
const saleController = require('../controllers/sale.controller');

const router = express.Router();

router.use(authenticate);

router.post('/', validate(createSaleSchema), saleController.createSale);
router.get('/', validate(listSalesQuerySchema, 'query'), saleController.listSales);
router.get('/:id', validateObjectIdParam('id'), saleController.getSaleById);
router.patch(
  '/:id',
  validateObjectIdParam('id'),
  validate(updateSaleSchema),
  saleController.updateSale
);
router.post('/:id/submit', validateObjectIdParam('id'), saleController.submitSale);
router.post(
  '/:id/review',
  requirePermission(PERMISSIONS.SALES_MANAGE),
  validateObjectIdParam('id'),
  saleController.reviewSale
);
router.post(
  '/:id/return',
  requirePermission(PERMISSIONS.SALES_MANAGE),
  validateObjectIdParam('id'),
  validate(returnSaleSchema),
  saleController.returnSale
);
router.post(
  '/:id/cancel',
  validateObjectIdParam('id'),
  validate(cancelSaleSchema),
  saleController.cancelSale
);

module.exports = router;
