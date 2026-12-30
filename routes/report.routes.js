const express = require('express');
const { ROLES } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { reportQuerySchema, reportExportQuerySchema } = require('../utils/validations/report.validation');
const reportCtrl = require('../controllers/report.controller');
const dashboardCtrl = require('../controllers/dashboard.controller');

const router = express.Router();
const reportRoles = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.SALES];

router.get('/reports', authenticate, authorize(...reportRoles), reportCtrl.listReports);
router.get(
  '/reports/:key/export',
  authenticate,
  authorize(...reportRoles),
  validate(reportExportQuerySchema, 'query'),
  reportCtrl.exportReportHandler
);
router.get(
  '/reports/:key',
  authenticate,
  authorize(...reportRoles),
  validate(reportQuerySchema, 'query'),
  reportCtrl.getReport
);

router.get('/dashboard/summary', authenticate, authorize(...reportRoles), dashboardCtrl.getSummary);
router.get('/report-exports', authenticate, authorize(ROLES.SUPER_ADMIN), reportCtrl.listExportLogs);

module.exports = router;
