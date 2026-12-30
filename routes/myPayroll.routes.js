const express = require('express');
const { ROLES } = require('../config/constants');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const { validateObjectIdParam } = require('../utils/validations/user.validation');
const myPayrollController = require('../controllers/myPayroll.controller');

const router = express.Router();
const staffAuth = [
  authenticate,
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.SALES, ROLES.ENGINEER, ROLES.ACCOUNTANT),
];

router.get('/employee-profile', ...staffAuth, myPayrollController.getMyProfile);
router.get('/payslips', ...staffAuth, myPayrollController.listMyPayslips);
router.get('/payslips/:id/pdf', ...staffAuth, validateObjectIdParam('id'), myPayrollController.downloadMyPayslipPdf);

module.exports = router;
