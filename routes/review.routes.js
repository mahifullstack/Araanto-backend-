const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { updateReviewSettingsSchema } = require('../utils/validations/notification.validation');
const reviewController = require('../controllers/review.controller');

const router = express.Router();

router.put(
  '/review-settings',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.REVIEW_MANAGE),
  validate(updateReviewSettingsSchema),
  reviewController.updateReviewSettings
);
router.post(
  '/me/review-shares/:id/opened',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validateObjectIdParam('id'),
  reviewController.markReviewOpened
);
router.get(
  '/review-shares',
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.REVIEW_MANAGE),
  reviewController.listReviewShares
);

module.exports = router;
