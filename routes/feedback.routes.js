const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const {
  listFeedbackQuerySchema,
  feedbackSummaryQuerySchema,
} = require('../utils/validations/feedback.validation');
const feedbackController = require('../controllers/feedback.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.FEEDBACK_VIEW)
);

router.get('/', validate(listFeedbackQuerySchema, 'query'), feedbackController.listFeedback);
router.get(
  '/summary',
  validate(feedbackSummaryQuerySchema, 'query'),
  feedbackController.getFeedbackSummary
);

module.exports = router;
