const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { ROLES } = require('../config/constants');
const {
  consentSchema,
  pointsBatchSchema,
  permissionStatusSchema,
  historyQuerySchema,
} = require('../utils/validations/tracking.validation');
const myTrackingController = require('../controllers/myTracking.controller');

const pointsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const router = express.Router();

router.use(authenticate, authorize(ROLES.SALES, ROLES.ENGINEER));

router.get('/status', myTrackingController.getStatus);
router.post('/consent', validate(consentSchema), myTrackingController.recordConsent);
router.post('/duty/start', myTrackingController.startDuty);
router.post('/duty/stop', myTrackingController.stopDuty);
router.post('/points', pointsLimiter, validate(pointsBatchSchema), myTrackingController.ingestPoints);
router.put('/permission', validate(permissionStatusSchema), myTrackingController.reportPermission);
router.get('/history', validate(historyQuerySchema, 'query'), myTrackingController.getHistory);

module.exports = router;
