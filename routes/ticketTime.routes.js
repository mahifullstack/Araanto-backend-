const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { PERMISSIONS } = require('../config/constants');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  agingQuerySchema,
  agingSummaryQuerySchema,
  timeReportQuerySchema,
} = require('../utils/validations/ticketTime.validation');
const ticketTimeController = require('../controllers/ticketTime.controller');
const ticketReportController = require('../controllers/ticketReport.controller');

const router = express.Router();

router.use(authenticate, requirePermission(PERMISSIONS.TASK_VIEW));

router.get('/aging', validate(agingQuerySchema, 'query'), ticketTimeController.getAgingTickets);
router.get(
  '/aging/summary',
  validate(agingSummaryQuerySchema, 'query'),
  ticketTimeController.getAgingSummary
);
router.get(
  '/time-report',
  validate(timeReportQuerySchema, 'query'),
  ticketReportController.getTimeReport
);
router.get('/:id/timeline', validateObjectIdParam('id'), ticketTimeController.getAdminTimeline);

module.exports = router;
