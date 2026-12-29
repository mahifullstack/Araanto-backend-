const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { googleReviewUrlSchema } = require('../utils/validations/feedback.validation');
const settingController = require('../controllers/setting.controller');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  requirePermission(PERMISSIONS.TICKET_CLOSE)
);

router.get('/google-review-url', settingController.getGoogleReviewUrl);
router.put(
  '/google-review-url',
  validate(googleReviewUrlSchema),
  settingController.setGoogleReviewUrl
);

module.exports = router;
