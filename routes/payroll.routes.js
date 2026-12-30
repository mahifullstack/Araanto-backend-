const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const {
  createPolicySchema,
  createPayrollRunSchema,
  reopenPayrollRunSchema,
  addAdjustmentSchema,
  updatePaymentStatusSchema,
} = require('../utils/validations/payroll.validation');
const payrollController = require('../controllers/payroll.controller');

const payrollRoutes = express.Router();
payrollRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

payrollRoutes.get('/policies', requirePermission(PERMISSIONS.PAYROLL_VIEW), payrollController.listPolicies);
payrollRoutes.post(
  '/policies',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validate(createPolicySchema),
  payrollController.createPolicy
);

payrollRoutes.get('/runs', requirePermission(PERMISSIONS.PAYROLL_VIEW), payrollController.listRuns);
payrollRoutes.post(
  '/runs',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validate(createPayrollRunSchema),
  payrollController.createRun
);
payrollRoutes.get(
  '/runs/:id',
  requirePermission(PERMISSIONS.PAYROLL_VIEW),
  validateObjectIdParam('id'),
  payrollController.getRunById
);
payrollRoutes.post(
  '/runs/:id/calculate',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validateObjectIdParam('id'),
  payrollController.calculateRun
);
payrollRoutes.post(
  '/runs/:id/submit-review',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validateObjectIdParam('id'),
  payrollController.submitReview
);
payrollRoutes.post(
  '/runs/:id/finalize',
  requirePermission(PERMISSIONS.PAYROLL_FINALIZE),
  validateObjectIdParam('id'),
  payrollController.finalizeRun
);
payrollRoutes.post(
  '/runs/:id/reopen',
  authorize(ROLES.SUPER_ADMIN),
  validateObjectIdParam('id'),
  validate(reopenPayrollRunSchema),
  payrollController.reopenRun
);
payrollRoutes.get(
  '/runs/:id/payslips',
  requirePermission(PERMISSIONS.PAYROLL_VIEW),
  validateObjectIdParam('id'),
  payrollController.listPayslipsByRun
);
payrollRoutes.get(
  '/runs/:id/export',
  requirePermission(PERMISSIONS.PAYROLL_VIEW),
  validateObjectIdParam('id'),
  payrollController.exportRunCsv
);

const payslipRoutes = express.Router();
payslipRoutes.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));
payslipRoutes.post(
  '/:id/adjustments',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validateObjectIdParam('id'),
  validate(addAdjustmentSchema),
  payrollController.addAdjustment
);
payslipRoutes.patch(
  '/:id/payment',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validateObjectIdParam('id'),
  validate(updatePaymentStatusSchema),
  payrollController.updatePaymentStatus
);
payslipRoutes.get(
  '/:id/pdf',
  requirePermission(PERMISSIONS.PAYROLL_VIEW),
  validateObjectIdParam('id'),
  payrollController.downloadPayslipPdf
);

module.exports = { payrollRoutes, payslipRoutes };
