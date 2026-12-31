const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');
const { ROLES } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const widgetAuth = require('../middlewares/widgetAuth');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const {
  issueWidgetTokenSchema,
  widgetTasksQuerySchema,
} = require('../utils/validations/widget.validation');
const widgetController = require('../controllers/widget.controller');

const widgetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const staffRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER, ROLES.ACCOUNTANT];

const meWidgetRoutes = express.Router();
meWidgetRoutes.get(
  '/attendance',
  widgetLimiter,
  authenticate,
  authorize(...env.attendanceRoles),
  widgetController.getAttendanceWidget
);
meWidgetRoutes.post(
  '/token',
  authenticate,
  authorize(...staffRoles),
  validate(issueWidgetTokenSchema),
  widgetController.issueToken
);
meWidgetRoutes.delete(
  '/token',
  authenticate,
  authorize(...staffRoles),
  widgetController.revokeToken
);

const publicWidgetRoutes = express.Router();
publicWidgetRoutes.get(
  '/summary',
  widgetLimiter,
  widgetAuth,
  authorize(...staffRoles),
  widgetController.getWidgetSummary
);
publicWidgetRoutes.get(
  '/tasks',
  widgetLimiter,
  widgetAuth,
  authorize(...staffRoles),
  validate(widgetTasksQuerySchema, 'query'),
  widgetController.getWidgetTasks
);

module.exports = { meWidgetRoutes, publicWidgetRoutes };
