const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const attachmentController = require('../controllers/attachment.controller');

const router = express.Router();

router.get(
  '/:complaintId/:attachmentId/url',
  authenticate,
  validateObjectIdParam('complaintId'),
  validateObjectIdParam('attachmentId'),
  attachmentController.getAttachmentUrl
);

router.get(
  '/stream/:complaintId/:attachmentId',
  validateObjectIdParam('complaintId'),
  validateObjectIdParam('attachmentId'),
  attachmentController.streamAttachment
);

module.exports = router;
