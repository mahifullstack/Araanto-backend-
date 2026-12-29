const express = require('express');
const validate = require('../middlewares/validate');
const optionalAuthenticate = require('../middlewares/optionalAuthenticate');
const { enquiryLimiter } = require('../middlewares/rateLimiters');
const catalogController = require('../controllers/catalog.controller');
const enquiryController = require('../controllers/enquiry.controller');
const { catalogProductsQuerySchema } = require('../services/catalog.service');
const { createEnquirySchema } = require('../utils/validations/enquiry.validation');

const router = express.Router();

router.get('/categories', catalogController.listCategories);
router.get('/products', validate(catalogProductsQuerySchema, 'query'), catalogController.listProducts);
router.get('/products/:slug', catalogController.getProductBySlug);
router.post(
  '/enquiries',
  enquiryLimiter,
  optionalAuthenticate,
  validate(createEnquirySchema),
  enquiryController.submitEnquiry
);

module.exports = router;
