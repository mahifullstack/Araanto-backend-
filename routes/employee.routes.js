const express = require('express');
const { ROLES, PERMISSIONS } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize, requirePermission } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const { createEmployeeSchema, updateEmployeeSchema } = require('../utils/validations/hr.validation');
const { createSalaryStructureSchema } = require('../utils/validations/payroll.validation');
const employeeController = require('../controllers/employee.controller');
const salaryController = require('../controllers/salary.controller');

const router = express.Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT));

router.get('/', requirePermission(PERMISSIONS.HR_VIEW), employeeController.listEmployees);
router.post(
  '/',
  requirePermission(PERMISSIONS.HR_MANAGE),
  validate(createEmployeeSchema),
  employeeController.createEmployee
);
router.get(
  '/:id',
  requirePermission(PERMISSIONS.HR_VIEW),
  validateObjectIdParam('id'),
  employeeController.getEmployeeById
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.HR_MANAGE),
  validateObjectIdParam('id'),
  validate(updateEmployeeSchema),
  employeeController.updateEmployee
);
router.get(
  '/:id/attendance-summary',
  requirePermission(PERMISSIONS.HR_VIEW),
  validateObjectIdParam('id'),
  employeeController.getAttendanceSummary
);
router.get(
  '/:id/salary-structures',
  requirePermission(PERMISSIONS.PAYROLL_VIEW),
  validateObjectIdParam('id'),
  salaryController.listSalaryStructures
);
router.post(
  '/:id/salary-structures',
  requirePermission(PERMISSIONS.PAYROLL_MANAGE),
  validateObjectIdParam('id'),
  validate(createSalaryStructureSchema),
  salaryController.createSalaryStructure
);

module.exports = router;
