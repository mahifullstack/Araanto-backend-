const express = require('express');
const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const widgetController = require('../controllers/widget.controller');

const router = express.Router();
const widgetLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

router.get(
  '/attendance',
  widgetLimiter,
  authenticate,
  authorize(...env.attendanceRoles),
  widgetController.getAttendanceWidget
);

module.exports = router;
