const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  listEnquiriesQuerySchema,
  assignEnquirySchema,
  updateEnquiryStatusSchema,
} = require('../utils/validations/enquiry.validation');
const enquiryController = require('../controllers/enquiry.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listEnquiriesQuerySchema, 'query'), enquiryController.listEnquiries);
router.get('/:id', validateObjectIdParam('id'), enquiryController.getEnquiryById);
router.patch(
  '/:id/assign',
  requirePermission(PERMISSIONS.ENQUIRY_MANAGE),
  validateObjectIdParam('id'),
  validate(assignEnquirySchema),
  enquiryController.assignEnquiry
);
router.patch(
  '/:id/status',
  validateObjectIdParam('id'),
  validate(updateEnquiryStatusSchema),
  enquiryController.updateStatus
);

module.exports = router;
