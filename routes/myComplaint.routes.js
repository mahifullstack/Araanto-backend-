const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { uploadComplaintMedia } = require('../middlewares/complaintUpload');
const { ROLES } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  locationInputSchema,
  cancelComplaintSchema,
  myComplaintsQuerySchema,
} = require('../utils/validations/complaint.validation');
const myComplaintController = require('../controllers/myComplaint.controller');
const closureController = require('../controllers/closure.controller');
const feedbackController = require('../controllers/feedback.controller');
const { customerCloseSchema, reopenSchema } = require('../utils/validations/closure.validation');
const { submitFeedbackSchema } = require('../utils/validations/feedback.validation');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.post('/', uploadComplaintMedia, myComplaintController.createComplaint);
router.get('/', validate(myComplaintsQuerySchema, 'query'), myComplaintController.listComplaints);
router.get('/locations', myComplaintController.getLocations);
router.get('/:id', validateObjectIdParam('id'), myComplaintController.getComplaintById);
router.get('/:id/timeline', validateObjectIdParam('id'), myComplaintController.getComplaintTimeline);
router.post(
  '/:id/attachments',
  validateObjectIdParam('id'),
  uploadComplaintMedia,
  myComplaintController.addAttachments
);
router.patch(
  '/:id/location',
  validateObjectIdParam('id'),
  validate(locationInputSchema),
  myComplaintController.updateLocation
);
router.post(
  '/:id/cancel',
  validateObjectIdParam('id'),
  validate(cancelComplaintSchema),
  myComplaintController.cancelComplaint
);
router.post(
  '/:id/close',
  validateObjectIdParam('id'),
  validate(customerCloseSchema),
  closureController.closeByCustomer
);
router.post(
  '/:id/reopen',
  validateObjectIdParam('id'),
  validate(reopenSchema),
  closureController.reopenByCustomer
);
router.post(
  '/:id/feedback',
  validateObjectIdParam('id'),
  validate(submitFeedbackSchema),
  feedbackController.submitFeedback
);
router.get(
  '/:id/feedback',
  validateObjectIdParam('id'),
  feedbackController.getMyFeedback
);

module.exports = router;
